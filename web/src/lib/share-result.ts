export function buildShareText(params: {
  scoreLabel: string;
  detail: string;
  url: string;
}): string {
  return `Я прошёл квиз Jewish History Quiz: ${params.scoreLabel}. ${params.detail} Попробуйте сами: ${params.url}`;
}

export function shareLinks(text: string, url: string) {
  const encodedText = encodeURIComponent(text);
  const encodedUrl = encodeURIComponent(url);
  return {
    whatsapp: `https://wa.me/?text=${encodedText}`,
    telegram: `https://t.me/share/url?url=${encodedUrl}&text=${encodedText}`,
  };
}
