import { Composition } from 'remotion';
import {
  PROMO_DURATION_IN_FRAMES,
  PROMO_FPS,
  PromoVideo,
} from './PromoVideo';

export const RemotionRoot = () => {
  return (
    <Composition
      id="TemporalHorizonPromoSquare"
      component={PromoVideo}
      durationInFrames={PROMO_DURATION_IN_FRAMES}
      fps={PROMO_FPS}
      width={1080}
      height={1080}
    />
  );
};
