export const config = {
  port: Number(process.env.PORT) || 3000,
  digitransitKey: process.env.DIGITRANSIT_SUBSCRIPTION_KEY,
  stopId: process.env.STOP_ID,
  renderScale: Number(process.env.RENDER_SCALE) === 1 ? 1 : 2,
};
