"use client";

import { ImagePlus, Loader2, X } from "lucide-react";
import { useId, useState } from "react";
import { toast } from "@/components/ui/toast";
import { getBrowserSupabase } from "@/lib/supabase/client";

const MAX_BYTES = 5 * 1024 * 1024;
const ACCEPTED = ["image/png", "image/jpeg", "image/webp", "image/gif"];

/** Uploads to the public `question-images` bucket (staff-only writes enforced by storage RLS). */
export function ImageUpload({ value, onChange, label }: { value: string; onChange: (url: string) => void; label: string }) {
  const id = useId();
  const [uploading, setUploading] = useState(false);

  async function upload(file: File) {
    if (!ACCEPTED.includes(file.type)) {
      toast.error("Please choose a PNG, JPG, WebP or GIF image.");
      return;
    }
    if (file.size > MAX_BYTES) {
      toast.error("Images must be 5 MB or smaller.");
      return;
    }
    setUploading(true);
    try {
      const supabase = getBrowserSupabase();
      const { data: auth } = await supabase.auth.getUser();
      const ext = file.name.split(".").pop()?.toLowerCase() ?? "png";
      const path = `${auth.user?.id ?? "anon"}/${crypto.randomUUID()}.${ext}`;
      const { error } = await supabase.storage.from("question-images").upload(path, file, { cacheControl: "31536000", contentType: file.type });
      if (error) throw error;
      onChange(supabase.storage.from("question-images").getPublicUrl(path).data.publicUrl);
    } catch (e) {
      toast.error(e instanceof Error ? `Upload failed: ${e.message}` : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  if (value) {
    return (
      <div className="relative">
        <span className="mb-1.5 block text-sm font-semibold">Image</span>
        {/* eslint-disable-next-line @next/next/no-img-element -- user-uploaded preview of arbitrary size */}
        <img src={value} alt="" className="h-28 w-full rounded-2xl border-2 border-ink object-cover" />
        <button
          type="button"
          onClick={() => onChange("")}
          className="absolute right-2 top-8 grid h-8 w-8 place-items-center rounded-lg border-2 border-ink bg-white"
          aria-label="Remove image"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    );
  }

  return (
    <div>
      <span className="mb-1.5 block text-sm font-semibold">Image</span>
      <label
        htmlFor={id}
        className="flex h-28 cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-ink/25 bg-white text-sm text-muted hover:border-ink focus-within:border-ink"
      >
        {uploading ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <ImagePlus className="h-5 w-5" aria-hidden />}
        {uploading ? "Uploading…" : "Add image"}
        <input
          id={id}
          type="file"
          accept={ACCEPTED.join(",")}
          className="sr-only"
          aria-label={label}
          disabled={uploading}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void upload(file);
            e.target.value = "";
          }}
        />
      </label>
    </div>
  );
}
