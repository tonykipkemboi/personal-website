'use client'

import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

export function ProseImage({
  src,
  alt,
  className,
  ...rest
}: React.ImgHTMLAttributes<HTMLImageElement>) {
  const dialog = useRef<HTMLDialogElement>(null)
  const opener = useRef<HTMLButtonElement>(null)
  const [isOpen, setIsOpen] = useState(false)
  const [zoom, setZoom] = useState(1)

  useEffect(() => {
    if (!isOpen) return
    const modal = dialog.current
    if (modal && !modal.open) {
      modal.showModal()
    }
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [isOpen])

  if (!src || typeof src !== 'string') {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        alt={alt ?? ''}
        className={`rounded-lg ${className ?? ''}`.trim()}
        {...rest}
      />
    )
  }

  function openModal() {
    setZoom(1)
    setIsOpen(true)
  }

  function handleClose() {
    setIsOpen(false)
    opener.current?.focus()
  }

  return (
    <>
      <button
        ref={opener}
        type="button"
        onClick={openModal}
        aria-label={
          alt
            ? `Open image in larger view: ${alt}`
            : 'Open image in larger view'
        }
        className="prose-image-zoom cursor-zoom-in rounded-lg border-0 bg-transparent p-0 text-left"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={alt ?? ''}
          className={`block h-auto w-full rounded-lg ${className ?? ''}`.trim()}
          {...rest}
        />
      </button>
      {isOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <dialog
            ref={dialog}
            onClose={handleClose}
            aria-label={alt || 'Diagram preview'}
            className="fixed m-auto w-[min(96vw,1400px)] max-w-none rounded-xl border border-neutral-200 bg-white p-0 text-neutral-900 shadow-2xl backdrop:bg-black/70"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 px-4 py-3">
              <span className="truncate text-sm font-medium">
                {alt || 'Diagram preview'}
              </span>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(1, z - 0.75))}
                  disabled={zoom <= 1}
                  className="rounded-md border border-neutral-300 px-3 py-1.5 text-sm disabled:opacity-40"
                >
                  Zoom out
                </button>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(2.5, z + 0.75))}
                  disabled={zoom >= 2.5}
                  className="rounded-md border border-neutral-300 px-3 py-1.5 text-sm disabled:opacity-40"
                >
                  Zoom in
                </button>
                <button
                  type="button"
                  onClick={() => dialog.current?.close()}
                  className="rounded-md bg-neutral-900 px-3 py-1.5 text-sm text-white"
                >
                  Close
                </button>
              </div>
            </div>
            {zoom > 1 && (
              <p className="m-0 border-b border-neutral-100 px-4 py-2 text-xs text-neutral-500">
                Scroll inside the frame to pan across the diagram.
              </p>
            )}
            <div
              className="max-h-[82dvh] overflow-auto overscroll-contain bg-[#ffffff] p-2 sm:p-4"
              role="region"
              aria-label="Zoomable diagram"
              // A focusable scroll region lets keyboard users pan a zoomed image.
              // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
              tabIndex={0}
            >
              <div style={{ width: `${zoom * 100}%` }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={src}
                  alt={alt ?? ''}
                  className="block h-auto w-full max-w-none rounded-md"
                />
              </div>
            </div>
          </dialog>,
          document.body
        )}
    </>
  )
}
