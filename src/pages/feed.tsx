import { lazy, Suspense, useEffect, useState, useRef } from "react";
import { Heart, MessageCircle, Share2, Trash2, Clock, User, Upload, X, Loader2, LogIn, Camera, Maximize2 } from "lucide-react";
import type { CapturedMedia } from "@/components/camera-capture-dialog";
import { compressImage } from "@/lib/image-compress";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useAuth } from "@/lib/session";
import { Link, useRoute } from "@/lib/router";
import { api, errorText } from "@/lib/api";
import { TIER_META } from "@/lib/constants";
import type { MediaPost, WidowRole } from "@/lib/types";
import { toast } from "sonner";
import { usePresignedUpload } from "@/hooks/use-presigned-upload";

function FeedMediaPhoto({
  src,
  alt,
  isFirst,
  onClick,
}: {
  src: string;
  alt: string;
  isFirst: boolean;
  onClick: () => void;
}) {
  const [loaded, setLoaded] = useState(false);

  return (
    <div className="relative min-h-48 w-full overflow-hidden rounded-lg bg-muted flex items-center justify-center">
      {!loaded && (
        <div className="absolute inset-0 flex items-center justify-center bg-muted/70 animate-pulse">
          <div className="size-6 rounded-full border-2 border-primary/30 border-t-primary animate-spin" />
        </div>
      )}
      <img
        src={src}
        alt={alt}
        className={cn(
          "block h-auto max-h-[640px] w-full cursor-zoom-in rounded-lg object-contain transition-opacity duration-300 group-hover:scale-[1.01]",
          loaded ? "opacity-100" : "opacity-0"
        )}
        width={640}
        height={480}
        loading={isFirst ? "eager" : "lazy"}
        decoding="async"
        fetchPriority={isFirst ? "high" : "low"}
        onLoad={() => setLoaded(true)}
        onClick={onClick}
      />
    </div>
  );
}

function FeedMediaVideo({
  src,
  onClick,
}: {
  src: string;
  onClick: () => void;
}) {
  return (
    <video
      src={src}
      controls
      playsInline
      preload="none"
      className="aspect-video w-full cursor-zoom-in rounded-lg bg-black object-contain"
      onClick={onClick}
    >
      Video tidak didukung
    </video>
  );
}

const CameraCaptureDialog = lazy(() =>
  import("@/components/camera-capture-dialog").then((module) => ({ default: module.CameraCaptureDialog }))
);

export function FeedPage() {
  const auth = useAuth();
  const { navigate } = useRoute();
  const [posts, setPosts] = useState<MediaPost[]>(() => {
    try {
      const cached = sessionStorage.getItem("pj_feed_cache");
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });
  const [loading, setLoading] = useState(() => {
    try {
      return !sessionStorage.getItem("pj_feed_cache");
    } catch {
      return true;
    }
  });
  const [commentText, setCommentText] = useState<Record<string, string>>({});
  const [showComments, setShowComments] = useState<Record<string, boolean>>({});
  const [uploadDialogOpen, setUploadDialogOpen] = useState(false);
  const [cameraDialogOpen, setCameraDialogOpen] = useState(false);
  const [previewPost, setPreviewPost] = useState<MediaPost | null>(null);
  const [compressingMedia, setCompressingMedia] = useState(false);
  const [visibleCount, setVisibleCount] = useState(6);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const [uploadForm, setUploadForm] = useState({
    type: "photo" as "photo" | "video",
    mediaUrl: "",
    caption: "",
    duration: undefined as number | undefined,
  });
  const [filePreview, setFilePreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const selectedFileRef = useRef<File | null>(null);
  const { uploading, uploadFile, error: uploadError, clearError } = usePresignedUpload();

  useEffect(() => {
    const openComposer = () => {
      sessionStorage.removeItem("feed-compose");
      setUploadDialogOpen(true);
    };
    if (sessionStorage.getItem("feed-compose") === "1") {
      sessionStorage.removeItem("feed-compose");
      setUploadDialogOpen(true);
    }
    window.addEventListener("feed:compose", openComposer);
    loadFeed();
    return () => window.removeEventListener("feed:compose", openComposer);
  }, []);

  useEffect(() => {
    const openCamera = () => {
      if (!auth.ready) {
        sessionStorage.setItem("feed-camera", "1");
        return;
      }
      sessionStorage.removeItem("feed-camera");
      if (!auth.account) {
        toast.info("Masuk terlebih dahulu untuk membuat postingan foto atau video.");
        navigate("/masuk");
        return;
      }
      setCameraDialogOpen(true);
    };

    const handleCameraRequest = () => openCamera();
    window.addEventListener("feed:camera", handleCameraRequest);
    if (auth.ready && sessionStorage.getItem("feed-camera") === "1") openCamera();
    return () => window.removeEventListener("feed:camera", handleCameraRequest);
  }, [auth.ready, auth.account, navigate]);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((prev) => (prev < posts.length ? Math.min(prev + 6, posts.length) : prev));
        }
      },
      { rootMargin: "400px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [posts.length]);

  async function loadFeed() {
    try {
      const data = await api<{ items: MediaPost[] }>("media.feed", { limit: 30 });
      setPosts(data.items);
      try {
        sessionStorage.setItem("pj_feed_cache", JSON.stringify(data.items));
      } catch {}
    } catch (error) {
      console.error("Failed to load feed:", error);
    } finally {
      setLoading(false);
    }
  }

  async function handleLike(postId: string) {
    if (!auth.account) {
      toast.info("Silakan masuk untuk menyukai postingan");
      navigate("/masuk");
      return;
    }
    try {
      const data = await api<{ likes: string[] }>("media.like", { postId });
      setPosts((prev) =>
        prev.map((p) => (p.id === postId ? { ...p, likes: data.likes } : p))
      );
    } catch (error) {
      toast.error(errorText(error) || "Gagal memberikan like");
    }
  }

  async function handleComment(postId: string) {
    if (!auth.account) {
      toast.info("Silakan masuk untuk memberikan komentar");
      navigate("/masuk");
      return;
    }
    const text = commentText[postId]?.trim();
    if (!text) return;

    try {
      const data = await api<{ comment: MediaPost["comments"][0] }>("media.comment", { postId, body: text });
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId ? { ...p, comments: [...p.comments, data.comment] } : p
        )
      );
      setCommentText((prev) => ({ ...prev, [postId]: "" }));
      toast.success("Komentar ditambahkan");
    } catch (error) {
      toast.error(errorText(error) || "Gagal menambahkan komentar");
    }
  }

  async function handleShare(postId: string) {
    try {
      const data = await api<{ shares: number }>("media.share", { postId });
      setPosts((prev) =>
        prev.map((p) => (p.id === postId ? { ...p, shares: data.shares } : p))
      );
      toast.success("Postingan dibagikan");
    } catch (error) {
      toast.error(errorText(error) || "Gagal membagikan postingan");
    }
  }

  async function handleDelete(postId: string) {
    if (!confirm("Hapus postingan ini?")) return;

    try {
      await api<{ deleted: boolean }>("media.delete", { postId });
      setPosts((prev) => prev.filter((p) => p.id !== postId));
      toast.success("Postingan dihapus");
    } catch (error) {
      toast.error(errorText(error) || "Gagal menghapus postingan");
    }
  }


  const handleCameraCapture = (media: CapturedMedia) => {
    if (filePreview) URL.revokeObjectURL(filePreview);
    selectedFileRef.current = media.file;
    setFilePreview(media.previewUrl);
    setUploadForm((prev) => ({
      ...prev,
      type: media.type,
      duration: media.duration,
    }));
    setUploadDialogOpen(true);
  };

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    const isVideo = file.type.startsWith("video/");
    const isImage = file.type.startsWith("image/");

    if (!isVideo && !isImage) {
      toast.error("Hanya file gambar atau video yang diperbolehkan");
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      toast.error("Ukuran file maksimal 10 MB");
      return;
    }

    selectedFileRef.current = file;

    const previewUrl = URL.createObjectURL(file);
    setFilePreview(previewUrl);

    if (isImage) {
      setCompressingMedia(true);
      try {
        const compressed = await compressImage(file, {
          maxWidth: 1600,
          maxHeight: 1600,
          quality: 0.76,
          maxSizeBytes: 1_500_000,
        });
        URL.revokeObjectURL(previewUrl);
        selectedFileRef.current = compressed;
        setFilePreview(URL.createObjectURL(compressed));
        setUploadForm((prev) => ({ ...prev, type: "photo" }));
      } finally {
        setCompressingMedia(false);
      }
      return;
    }

    if (isVideo) {
      setUploadForm((prev) => ({ ...prev, type: "video" }));
      const tempVideo = document.createElement("video");
      tempVideo.preload = "metadata";
      tempVideo.onloadedmetadata = () => {
        window.URL.revokeObjectURL(tempVideo.src);
        const dur = Math.round(tempVideo.duration);
        if (dur > 0) {
          setUploadForm((prev) => ({
            ...prev,
            duration: dur,
          }));
        }
      };
      tempVideo.src = previewUrl;
    } else {
      setUploadForm((prev) => ({ ...prev, type: "photo", duration: undefined }));
    }
  }

  function clearFileSelection() {
    if (filePreview) URL.revokeObjectURL(filePreview);
    setFilePreview(null);
    selectedFileRef.current = null;
    setUploadForm((prev) => ({ ...prev, mediaUrl: "" }));
    clearError();
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function handleUpload() {
    const file = selectedFileRef.current;
    if (!file) {
      toast.error("File harus dipilih");
      return;
    }

    try {
      const result = await uploadFile(file, "public");
      if (!result) {
        toast.error(uploadError || "Upload gagal");
        return;
      }

      const mediaUrl = result.publicUrl || result.key;
      const data = await api<{ post: MediaPost }>("media.create", {
        type: uploadForm.type,
        mediaUrl,
        caption: uploadForm.caption || null,
        duration: uploadForm.type === "video" ? (uploadForm.duration || 6) : null,
      });

      setPosts((prev) => {
        const updated = [data.post, ...prev];
        try { sessionStorage.setItem("pj_feed_cache", JSON.stringify(updated)); } catch {}
        return updated;
      });
      setVisibleCount((prev) => prev + 1);
      setUploadDialogOpen(false);
      setUploadForm({ type: "photo", mediaUrl: "", caption: "", duration: undefined });
      if (filePreview) URL.revokeObjectURL(filePreview);
      setFilePreview(null);
      selectedFileRef.current = null;
      if (fileInputRef.current) fileInputRef.current.value = "";
      toast.success("Postingan berhasil ditambahkan");
    } catch (error) {
      toast.error(errorText(error) || "Gagal menambahkan postingan");
    }
  }

  function formatTime(dateString: string) {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return "Baru saja";
    if (diffMins < 60) return `${diffMins} menit lalu`;
    if (diffHours < 24) return `${diffHours} jam lalu`;
    if (diffDays < 7) return `${diffDays} hari lalu`;
    return date.toLocaleDateString("id-ID");
  }

  if (loading) {
    return (
      <div className="container mx-auto px-4 py-8">
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <Card key={i} className="animate-pulse">
              <CardHeader className="h-20" />
              <CardContent className="h-64" />
            </Card>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex flex-col gap-4 rounded-xl border border-primary/20 bg-primary/5 p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Feed komunitas</h1>
            <p className="mt-1 text-sm text-muted-foreground">Cerita, karya, dan kabar terbaru dari anggota Panti Janda.</p>
          </div>
          {auth.account ? (
            <div className="flex w-full items-center gap-2 sm:ml-auto sm:w-auto">
              <Button
                variant="outline"
                size="sm"
                className="gap-2 border-primary/40 text-primary hover:bg-primary/10"
                onClick={() => setCameraDialogOpen(true)}
                title="Kamera Langsung"
              >
                <Camera className="size-4" aria-hidden />
                <span>Kamera</span>
              </Button>
              <Dialog open={uploadDialogOpen} onOpenChange={setUploadDialogOpen}>
                <DialogTrigger asChild>
                  <Button size="sm" className="flex-1 gap-2 sm:flex-none" title="Posting Foto/Video">
                    <Upload className="size-4" aria-hidden />
                    <span>Buat postingan</span>
                  </Button>
                </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Buat Postingan Baru</DialogTitle>
                </DialogHeader>
                <div className="space-y-4">
                  <div>
                    <label className="mb-2 block text-sm font-medium">Tipe Media</label>
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        variant={uploadForm.type === "photo" ? "default" : "outline"}
                        onClick={() => {
                          if (uploadForm.type !== "photo") {
                            clearFileSelection();
                            setUploadForm((prev) => ({ ...prev, type: "photo" }));
                          }
                        }}
                      >
                        Foto
                      </Button>
                      <Button
                        type="button"
                        variant={uploadForm.type === "video" ? "default" : "outline"}
                        onClick={() => {
                          if (uploadForm.type !== "video") {
                            clearFileSelection();
                            setUploadForm((prev) => ({ ...prev, type: "video" }));
                          }
                        }}
                      >
                        Video Pendek
                      </Button>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label className="text-sm font-medium">Media Postingan</label>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 text-xs text-primary gap-1 px-2"
                        onClick={() => setCameraDialogOpen(true)}
                      >
                        <Camera className="size-3.5" />
                        <span>Buka Kamera ({uploadForm.type === "photo" ? "Foto" : "Video"})</span>
                      </Button>
                    </div>

                    {filePreview ? (
                      <div className="relative">
                        {uploadForm.type === "photo" ? (
                          <img src={filePreview} alt="Preview" className="max-h-64 w-full rounded-lg object-contain" />
                        ) : (
                          <video src={filePreview} controls className="max-h-64 w-full rounded-lg" />
                        )}
                        <button
                          type="button"
                          onClick={clearFileSelection}
                          className="absolute top-2 right-2 flex size-8 items-center justify-center rounded-full bg-destructive text-white"
                        >
                          <X className="size-4" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-col gap-3 rounded-lg border-2 border-dashed border-border bg-muted/20 p-6 text-center">
                        <div className="flex flex-wrap items-center justify-center gap-2">
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            className="gap-1.5"
                            onClick={() => setCameraDialogOpen(true)}
                          >
                            <Camera className="size-4 text-primary" />
                            <span>Kamera Langsung ({uploadForm.type === "photo" ? "Foto" : "Rekam Video"})</span>
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="gap-1.5"
                            onClick={() => fileInputRef.current?.click()}
                          >
                            <Upload className="size-4" />
                            <span>Pilih Berkas/Galeri</span>
                          </Button>
                        </div>
                        <span className="text-xs text-muted-foreground">
                          {uploadForm.type === "photo"
                            ? "Foto langsung dari kamera atau file JPG/PNG/WebP"
                            : "Video kamera langsung durasi maks 6 detik atau file MP4/WebM"}
                        </span>
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept={uploadForm.type === "photo" ? "image/*" : "video/*"}
                          onChange={handleFileSelect}
                          className="hidden"
                        />
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-medium">Caption</label>
                    <Textarea
                      value={uploadForm.caption}
                      onChange={(e) => setUploadForm({ ...uploadForm, caption: e.target.value })}
                      placeholder="Tulis caption..."
                      rows={3}
                    />
                  </div>

                  <Button onClick={handleUpload} className="w-full" disabled={uploading || compressingMedia}>
                    {(uploading || compressingMedia) && <Loader2 className="mr-2 size-4 animate-spin" />}
                    {compressingMedia ? "Mengoptimalkan media..." : uploading ? "Mengunggah..." : "Posting"}
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
            </div>
          ) : (
            <Button className="w-full sm:w-auto" onClick={() => navigate("/masuk")}>Posting Foto/Video</Button>
          )}
        </div>

        {!auth.account && (
          <Card className="border-primary/20 bg-primary/5">
            <CardContent className="flex flex-col sm:flex-row items-center justify-between gap-3 p-4">
              <div className="flex items-center gap-3">
                <div className="flex size-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <LogIn className="size-5" />
                </div>
                <div className="text-left">
                  <p className="text-sm font-semibold">Selamat datang di Feed Komunitas</p>
                  <p className="text-xs text-muted-foreground">Masuk untuk memposting foto/video, memberi like, dan berkomentar.</p>
                </div>
              </div>
              <Button asChild size="sm">
                <Link to="/masuk">Masuk Akun</Link>
              </Button>
            </CardContent>
          </Card>
        )}

        {posts.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center">
              <p className="text-muted-foreground">Belum ada postingan</p>
            </CardContent>
          </Card>
        ) : (
          posts.slice(0, visibleCount).map((post, index) => {
            const isLiked = auth.account ? post.likes.includes(auth.account.id) : false;
            const isOwner = auth.account ? post.accountId === auth.account.id : false;

            return (
              <Card key={post.id}>
                <CardHeader className="flex flex-row items-center justify-between space-y-0">
                  <Link
                    to={`/janda/${post.authorProfileId ?? post.accountId}`}
                    className="flex items-center gap-3 transition-opacity hover:opacity-85"
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary/10">
                      {post.authorPhoto ? (
                        <img src={post.authorPhoto} alt={post.authorName} className="h-full w-full object-cover" width={40} height={40} loading="lazy" decoding="async" />
                      ) : (
                        <User className="h-5 w-5 text-primary" />
                      )}
                    </div>
                    <div>
                      <p className="font-semibold text-foreground hover:underline">{post.authorName}</p>
                      <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <Badge variant="secondary">
                          {TIER_META[post.authorTier as WidowRole]?.label ?? (post.authorTier === "public" ? "Mitra" : post.authorTier)}
                        </Badge>
                        <span>•</span>
                        <span>{formatTime(post.createdAt)}</span>
                      </div>
                    </div>
                  </Link>
                  {isOwner && (
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleDelete(post.id)}
                      className="text-destructive hover:text-destructive"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </CardHeader>

                <CardContent className="space-y-4">
                  <div className="group relative overflow-hidden rounded-lg bg-muted">
                    {post.type === "photo" ? (
                      <FeedMediaPhoto
                        src={post.mediaUrl}
                        alt={post.caption || "Foto"}
                        isFirst={index === 0}
                        onClick={() => setPreviewPost(post)}
                      />
                    ) : (
                      <FeedMediaVideo
                        src={post.mediaUrl}
                        onClick={() => setPreviewPost(post)}
                      />
                    )}
                    <button
                      type="button"
                      aria-label={`Buka ${post.type === "photo" ? "foto" : "video"} dalam layar penuh`}
                      title="Buka layar penuh"
                      className="absolute right-3 top-3 flex size-9 items-center justify-center rounded-full bg-black/65 text-white opacity-0 shadow-lg transition-opacity hover:bg-black/80 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white group-hover:opacity-100"
                      onClick={() => setPreviewPost(post)}
                    >
                      <Maximize2 className="size-4" aria-hidden />
                    </button>
                    <span className="pointer-events-none absolute bottom-3 left-3 rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-medium text-white opacity-0 transition-opacity group-hover:opacity-100">
                      Sentuh untuk layar penuh
                    </span>
                  </div>

                  {post.caption && <p className="text-sm">{post.caption}</p>}

                  <div className="flex items-center gap-4 border-t pt-4">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleLike(post.id)}
                      className={isLiked ? "text-red-500" : ""}
                    >
                      <Heart
                        className={`mr-1 h-4 w-4 ${isLiked ? "fill-current" : ""}`}
                      />
                      {post.likes.length}
                    </Button>

                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        setShowComments((prev) => ({ ...prev, [post.id]: !prev[post.id] }))
                      }
                    >
                      <MessageCircle className="mr-1 h-4 w-4" />
                      {post.comments.length}
                    </Button>

                    <Button variant="ghost" size="sm" onClick={() => handleShare(post.id)}>
                      <Share2 className="mr-1 h-4 w-4" />
                      {post.shares}
                    </Button>

                    {post.type === "video" && (
                      <div className="ml-auto flex items-center gap-1 text-xs text-muted-foreground">
                        <Badge variant="outline" className="text-[10px] py-0 px-1.5 font-normal">Video</Badge>
                      </div>
                    )}
                  </div>

                  {showComments[post.id] && (
                    <div className="space-y-3 border-t pt-4">
                      {post.comments.map((comment) => (
                        <div key={comment.id} className="flex gap-2">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary">
                            <User className="h-4 w-4" />
                          </div>
                          <div className="flex-1">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-semibold">{comment.authorName}</span>
                              <span className="text-xs text-muted-foreground">
                                {formatTime(comment.createdAt)}
                              </span>
                            </div>
                            <p className="text-sm">{comment.body}</p>
                          </div>
                        </div>
                      ))}

                      <div className="flex gap-2">
                        <Input
                          value={commentText[post.id] || ""}
                          onChange={(e) =>
                            setCommentText((prev) => ({ ...prev, [post.id]: e.target.value }))
                          }
                          placeholder="Tulis komentar..."
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              handleComment(post.id);
                            }
                          }}
                        />
                        <Button size="sm" onClick={() => handleComment(post.id)}>
                          Kirim
                        </Button>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })
        )}

        {visibleCount < posts.length && (
          <div ref={sentinelRef} className="flex justify-center py-6">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setVisibleCount((prev) => Math.min(prev + 6, posts.length))}
              className="gap-2 text-xs"
            >
              <Loader2 className="size-3.5 animate-spin" />
              Tampilkan lebih banyak ({posts.length - visibleCount} konten tersisa)
            </Button>
          </div>
        )}
      </div>
      {cameraDialogOpen && (
        <Suspense fallback={null}>
          <CameraCaptureDialog
            open={cameraDialogOpen}
            onOpenChange={setCameraDialogOpen}
            allowedModes="both"
            maxVideoSeconds={300}
            onCapture={handleCameraCapture}
          />
        </Suspense>
      )}
      <Dialog open={Boolean(previewPost)} onOpenChange={(open) => !open && setPreviewPost(null)}>
        <DialogContent
          className="h-[100dvh] w-screen max-w-none rounded-none border-0 bg-black/95 p-4 text-white sm:max-w-none sm:p-8"
          aria-describedby={undefined}
        >
          <DialogHeader className="sr-only">
            <DialogTitle>Preview layar penuh</DialogTitle>
          </DialogHeader>
          {previewPost && (
            <div className="flex h-full w-full flex-col items-center justify-center gap-4">
              <div className="w-full max-w-6xl text-center text-sm text-white/75">
                {previewPost.type === "video" ? "Preview video landscape" : "Preview foto"}
              </div>
              {previewPost.type === "photo" ? (
                <img
                  src={previewPost.mediaUrl}
                  alt={previewPost.caption || "Preview foto layar penuh"}
                  className="max-h-[calc(100dvh-7rem)] max-w-full object-contain"
                />
              ) : (
                <video
                  src={previewPost.mediaUrl}
                  controls
                  autoPlay
                  playsInline
                  preload="metadata"
                  className="aspect-video h-auto max-h-[calc(100dvh-7rem)] w-full max-w-6xl rounded-lg bg-black object-contain shadow-2xl"
                >
                  Video tidak didukung
                </video>
              )}
              {previewPost.caption && (
                <p className="max-w-3xl text-center text-sm text-white/85">{previewPost.caption}</p>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
