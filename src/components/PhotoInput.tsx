"use client";

import { Camera, Upload } from "lucide-react";
import { useRef } from "react";
import { Button } from "./ui";

/** Two buttons: take a photo with the phone camera, or pick a file. */
export function PhotoInput({
  onPick,
  disabled,
  accept = "image/*",
  label = "Take photo",
  multiple,
}: {
  onPick: (file: File) => void;
  disabled?: boolean;
  accept?: string;
  label?: string;
  /** Let "Upload file" pick several files; onPick runs once per file. */
  multiple?: boolean;
}) {
  const camera = useRef<HTMLInputElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const handle = (e: React.ChangeEvent<HTMLInputElement>) => {
    for (const f of Array.from(e.target.files ?? [])) onPick(f);
    e.target.value = "";
  };
  return (
    <div className="flex flex-wrap gap-2">
      <Button type="button" disabled={disabled} onClick={() => camera.current?.click()}>
        <Camera size={16} /> {label}
      </Button>
      <Button type="button" variant="secondary" disabled={disabled} onClick={() => file.current?.click()}>
        <Upload size={16} /> Upload file
      </Button>
      <input ref={camera} type="file" accept="image/*" capture="environment" className="hidden" onChange={handle} />
      <input ref={file} type="file" accept={accept} multiple={multiple} className="hidden" onChange={handle} />
    </div>
  );
}
