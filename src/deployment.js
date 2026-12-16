export const isPages = import.meta.env.MODE === 'pages';

export function assetUrl(path) {
  return import.meta.env.BASE_URL + path;
}
