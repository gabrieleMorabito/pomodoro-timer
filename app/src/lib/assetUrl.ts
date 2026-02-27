type RemotionWindow = Window & {
  remotion_staticBase?: string;
};

export const getAssetUrl = (path: string) => {
  if (typeof window === 'undefined') return path;
  const remotionBase = (window as RemotionWindow).remotion_staticBase;
  if (!remotionBase) return path;

  const normalizedBase = remotionBase.endsWith('/') ? remotionBase : `${remotionBase}/`;
  const normalizedPath = path.replace(/^\/+/, '');
  return `${normalizedBase}${normalizedPath}`;
};
