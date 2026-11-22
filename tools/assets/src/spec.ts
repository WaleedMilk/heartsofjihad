export interface AssetSpec {
  /** unique id; becomes atlas frame name */
  id: string;
  /** square pixel size at 1x */
  size: number;
  svg: () => string;
}
