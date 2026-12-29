export const ASSET_CODES = ["XLM", "USDC", "EURC"] as const;
export type AssetCode = (typeof ASSET_CODES)[number];

const ISSUERS: Record<string, AssetCode> = {
  "USDC:GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN": "USDC",
  "EURC:GDHU6WRG4IEQXM5NZ4BMPKOXHW76MZM4Y2IEMFDVXBSDP6SJY4ITNPP2": "EURC",
};

/** Aset dikenali dari kode dan penerbitnya, supaya token palsu berkode sama tidak lolos. */
export function supportedAsset(assetId: string): AssetCode | undefined {
  return assetId === "native" ? "XLM" : ISSUERS[assetId];
}

export function assetName(assetId: string): string {
  return assetId === "native" ? "XLM" : assetId.split(":")[0];
}
