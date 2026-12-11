// `?raw` imports (webpack asset/source in next.config.mjs).
declare module "*?raw" {
  const source: string;
  export default source;
}
