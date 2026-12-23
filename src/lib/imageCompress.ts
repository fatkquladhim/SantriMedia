/**
 * Kompresi gambar sisi klien menjadi WebP (maks 1280px, kualitas 0.72)
 * untuk screenshot revisi agar hemat ruang storage (< 150 KB per gambar).
 */
export async function compressImageToWebp(
    file: File,
    maxDimension = 1280,
    quality = 0.72
): Promise<File> {
    if (typeof window === 'undefined' || !file.type.startsWith('image/')) {
        return file
    }

    const bitmapUrl = URL.createObjectURL(file)
    try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
            const el = new Image()
            el.onload = () => resolve(el)
            el.onerror = () => reject(new Error('Gagal membaca gambar'))
            el.src = bitmapUrl
        })

        const scale = Math.min(1, maxDimension / Math.max(img.width || 1, img.height || 1))
        const targetW = Math.max(1, Math.round(img.width * scale))
        const targetH = Math.max(1, Math.round(img.height * scale))

        const canvas = document.createElement('canvas')
        canvas.width = targetW
        canvas.height = targetH
        const ctx = canvas.getContext('2d')
        if (!ctx) return file
        ctx.drawImage(img, 0, 0, targetW, targetH)

        const blob = await new Promise<Blob | null>((resolve) => {
            canvas.toBlob(
                (webpBlob) => {
                    if (webpBlob && webpBlob.type === 'image/webp') {
                        resolve(webpBlob)
                    } else {
                        canvas.toBlob((jpgBlob) => resolve(jpgBlob), 'image/jpeg', quality)
                    }
                },
                'image/webp',
                quality
            )
        })

        if (!blob) return file
        const ext = blob.type === 'image/webp' ? 'webp' : 'jpg'
        return new File([blob], `revisi-${Date.now()}.${ext}`, { type: blob.type })
    } finally {
        URL.revokeObjectURL(bitmapUrl)
    }
}
