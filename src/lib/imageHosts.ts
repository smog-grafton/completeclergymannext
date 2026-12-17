export const imageHosts = [
  "pub-2d02ec60b4684c4d8b9a6a46fb437c04.r2.dev",
  "portal.completeclergyman.org",
  "www.completeclergyman.org",
  "completeclergyman.org",
  "images.unsplash.com",
  "images.pexels.com",
  "i.ytimg.com",
  "upload.wikimedia.org",
  ...(process.env.NEXT_PUBLIC_MEDIA_IMAGE_HOSTS ?? "")
    .split(",")
    .map((h) => h.trim())
    .filter(Boolean),
];
