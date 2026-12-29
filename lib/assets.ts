export const ASSET_CODES = ["XLM", "USDC", "EURC"] as const;
export type AssetCode = (typeof ASSET_CODES)[number];

/** `issuer` is null only for XLM, the native asset. */
export type AssetRef = { asset: string; issuer: string | null };

const ISSUERS: Record<string, AssetCode> = {
  "USDC:GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN": "USDC",
  "EURC:GDHU6WRG4IEQXM5NZ4BMPKOXHW76MZM4Y2IEMFDVXBSDP6SJY4ITNPP2": "EURC",
};

/** Assets are matched by code and issuer, so a fake token with the same code does not pass. */
export function supportedAsset(assetId: string): AssetCode | undefined {
  return assetId === "native" ? "XLM" : ISSUERS[assetId];
}

export function toAssetRef(assetId: string): AssetRef {
  if (assetId === "native") return { asset: "XLM", issuer: null };
  const [asset, issuer] = assetId.split(":");
  return { asset, issuer };
}

export function isSupported({ asset, issuer }: AssetRef): boolean {
  return issuer === null || supportedAsset(`${asset}:${issuer}`) !== undefined;
}
