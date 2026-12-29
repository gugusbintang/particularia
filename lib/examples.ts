export const EXAMPLES = [
  {
    hash: "c719a790f298d3e8a5a306b0845e42c0a2346a50ecd185efcf8fc68421fd2e4d",
    label: "agak_mahal",
    kind: "cut",
    sent: { asset: "XLM", amount: "500" },
    received: { asset: "USDC", amount: "55.59" },
    costUsd: "0.3181",
  },
  {
    hash: "93b44bce57a9e0f79a9dca34897005a5691ef44cc8cf3d90f3aa8e0c7d024bfd",
    label: "wajar",
    kind: "swap",
    sent: { asset: "EURC", amount: "128.05" },
    received: { asset: "USDC", amount: "136.27" },
    costUsd: "0.4578",
  },
  {
    hash: "4e5c722ef15dd8cb608925ce0c7a533ff7a6073d5e98904ed4a5e5fe6adac4c1",
    label: "wajar",
    kind: "transfer",
    sent: { asset: "USDC", amount: "5.02" },
    received: { asset: "XLM", amount: "45.28" },
    costUsd: "0.0068",
  },
  {
    hash: "e4ce8bb36858a8010ac5bc73bdb72e51496fb0004e9d0bc966dccfddff4ff6b7",
    kind: "largeCut",
    sent: { asset: "XLM", amount: "1176.47" },
    received: { asset: "TOKENIZATION", amount: "1000" },
    cutPercent: "15.0000",
    cutUsd: "19.7586",
  },
] as const;
