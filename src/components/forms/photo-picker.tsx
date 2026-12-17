"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, ImageIcon, Upload } from "lucide-react";

const ACCEPT = "image/jpeg,image/png,image/webp";

function usePreview(initial: string | null) {
  const [url, setUrl] = useState<string | null>(initial);
  const [tooBig, setTooBig] = useState(false);
  const made = useRef<string | null>(null);
  useEffect(() => () => { if (made.current) URL.revokeObjectURL(made.current); }, []);
  const onChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (made.current) URL.revokeObjectURL(made.current);
    made.current = null;
    if (!f) return setUrl(initial);
    if (f.size > 5 * 1024 * 1024) {
      setTooBig(true);
      e.target.value = "";
      return setUrl(initial);
    }
    setTooBig(false);
    made.current = URL.createObjectURL(f);
    setUrl(made.current);
  };
  return { url, tooBig, onChange };
}

/** "Upload Property Photo" card from Add Property (mockup 2); doubles as a large preview on desktop. */
export function CoverPhotoPicker({ name = "photo", current, title, caption, error }: { name?: string; current?: string | null; title: string; caption: string; error?: string }) {
  const { url, tooBig, onChange } = usePreview(current ?? null);
  return (
    <div>
      <label className="group block cursor-pointer">
        <span className="flex items-center gap-4 rounded-3xl bg-coral-50 p-4 ring-coral-400 group-focus-within:ring-2 lg:flex-col lg:items-stretch lg:p-5">
          <span className="relative inline-flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-coral-100 text-coral-500 lg:aspect-[4/3] lg:size-auto lg:w-full">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {url ? <img src={url} alt="" className="absolute inset-0 size-full object-cover" /> : <ImageIcon className="size-10 lg:size-14" strokeWidth={1.5} />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[17px] font-semibold text-navy-900">{url ? "Change photo" : title}</span>
            <span className="block text-sm text-muted">{caption}</span>
          </span>
          <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-coral-100 text-coral-500 lg:hidden"><Upload className="size-5" /></span>
          <span className="hidden items-center justify-center gap-2 rounded-2xl bg-white py-2.5 text-sm font-medium text-coral-600 lg:flex"><Upload className="size-4" /> {url ? "Choose another photo" : "Choose a photo"}</span>
        </span>
        <input type="file" name={name} accept={ACCEPT} onChange={onChange} className="sr-only" />
      </label>
      {(tooBig || error) && <p className="mt-1.5 px-2 text-sm text-danger-600" role="alert">{tooBig ? "Photos must be 5 MB or smaller." : error}</p>}
    </div>
  );
}

/** Portrait with a coral camera badge (Add Tenant, mockup 1). */
export function AvatarPhotoPicker({ name = "photo", current, error, size = 132 }: { name?: string; current?: string | null; error?: string; size?: number }) {
  const { url, tooBig, onChange } = usePreview(current ?? null);
  return (
    <div className="flex flex-col items-center">
      <label className="relative cursor-pointer" style={{ width: size, height: size }}>
        <span className="flex size-full items-center justify-center overflow-hidden rounded-[2rem] bg-coral-100 text-coral-400">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {url ? <img src={url} alt="" className="size-full object-cover" /> : <PersonArt />}
        </span>
        <span className="absolute -right-3 -bottom-2 inline-flex size-12 items-center justify-center rounded-full bg-coral-500 text-white ring-4 ring-surface">
          <Camera className="size-5" />
        </span>
        <input type="file" name={name} accept={ACCEPT} capture="user" onChange={onChange} className="sr-only" aria-label="Tenant photo" />
      </label>
      {(tooBig || error) && <p className="mt-2 text-sm text-danger-600" role="alert">{tooBig ? "Photos must be 5 MB or smaller." : error}</p>}
    </div>
  );
}

function PersonArt() {
  return (
    <svg viewBox="0 0 120 120" className="size-full" aria-hidden>
      <circle cx="60" cy="48" r="22" fill="#fdb8a6" />
      <path d="M38 44c0-16 10-24 23-24 12 0 22 7 22 20-6-6-16-8-27-6-7 1-13 5-18 10z" fill="#1d2045" />
      <path d="M18 120c3-24 20-38 42-38s39 14 42 38z" fill="#fd6a5f" />
    </svg>
  );
}

/** Several photos at once (repair requests, expense receipts); thumbnails preview before upload. */
export function MultiPhotoPicker({ name = "photos", max = 4, label = "Add photos", error }: { name?: string; max?: number; label?: string; error?: string }) {
  const [urls, setUrls] = useState<string[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]);
  const onChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = [...(e.target.files ?? [])];
    urls.forEach((u) => URL.revokeObjectURL(u));
    if (files.length > max) { setProblem(`Choose up to ${max} photos.`); e.target.value = ""; return setUrls([]); }
    if (files.some((f) => f.size > 5 * 1024 * 1024)) { setProblem("Each photo must be 5 MB or smaller."); e.target.value = ""; return setUrls([]); }
    setProblem(null);
    setUrls(files.map((f) => URL.createObjectURL(f)));
  };
  return (
    <div>
      <div className="flex flex-wrap gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {urls.map((u) => <img key={u} src={u} alt="" className="size-20 rounded-2xl object-cover" />)}
        <label className="inline-flex size-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl bg-field text-xs text-navy-700 ring-coral-400 focus-within:ring-2 hover:bg-lavender-200">
          <Camera className="size-6" />
          {urls.length ? "Change" : label}
          <input type="file" name={name} accept={ACCEPT} multiple onChange={onChange} className="sr-only" />
        </label>
      </div>
      {(problem || error) && <p className="mt-1.5 px-2 text-sm text-danger-600" role="alert">{problem ?? error}</p>}
    </div>
  );
}
