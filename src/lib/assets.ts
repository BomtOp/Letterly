/** A picture made smaller for the screen, and kept near the people looking at it. Finished files always use the original. */
export const small = (url: string, w: 640 | 1920) => `/_next/image?url=${encodeURIComponent(url)}&w=${w}&q=${w === 640 ? 75 : 90}`;
export const brandUrl = (path: string) => `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/brand/${path}`;
