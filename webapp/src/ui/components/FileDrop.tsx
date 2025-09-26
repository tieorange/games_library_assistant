import React, { useRef, useState } from 'react'

type Props = {
  onFile: (file: File) => void
}

export function FileDrop({ onFile }: Props) {
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [isOver, setIsOver] = useState(false)

  return (
    <div
      className={"border-2 border-dashed rounded p-6 text-center cursor-pointer " + (isOver ? "bg-gray-100" : "bg-white")}
      onDragOver={(e: any) => { e.preventDefault(); setIsOver(true) }}
      onDragLeave={() => setIsOver(false)}
      onDrop={(e: any) => {
        e.preventDefault(); setIsOver(false)
        if (e.dataTransfer.files?.[0]) onFile(e.dataTransfer.files[0])
      }}
      onClick={() => inputRef.current?.click()}
    >
      <input
        ref={inputRef}
        type="file"
        accept="application/json"
        className="hidden"
        onChange={(e: any) => { const f = e.target.files?.[0]; if (f) onFile(f) }}
      />
      <div className="text-sm text-gray-600">Drag and drop psn_games.json here or click to select</div>
    </div>
  )
}