const RATING_MAP = {
  agree: { ratingValue: 4, alternateName: "Supported" },
  clarify: { ratingValue: 3, alternateName: "Needs context" },
  decline: { ratingValue: 2, alternateName: "Cannot say" },
  challenge: { ratingValue: 1, alternateName: "Disputed" }
};

export function toClaimReview(slip, { url = "", authorName = "Stet Source Record Origin" } = {}) {
  const stance = String(slip?.stance || "clarify").toLowerCase();
  const rating = RATING_MAP[stance] || RATING_MAP.clarify;
  return {
    "@context": "https://schema.org",
    "@type": "ClaimReview",
    url: url || slip?.inReplyTo || slip?.sourceOrigin || "",
    claimReviewed: slip?.body || "",
    itemReviewed: {
      "@type": "CreativeWork",
      name: slip?.recordId || "",
      datePublished: slip?.createdAt || "",
      author: { "@type": "Organization", name: authorName }
    },
    author: { "@type": "Organization", name: authorName },
    reviewRating: {
      "@type": "Rating",
      ratingValue: rating.ratingValue,
      bestRating: 4,
      worstRating: 1,
      alternateName: rating.alternateName
    }
  };
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Content-Type", "application/ld+json; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=300");

  const sig = String(req.query?.sig || "").trim();
  const review = toClaimReview(
    {
      recordId: "sumner-bmj-2014",
      passageId: "p1",
      stance: "clarify",
      body: "Passage p1 reports 40% exaggerated advice in an observational sample of 462 UK university press releases.",
      createdAt: "2026-12-27T10:00:00.000Z",
      sourceOrigin: "https://citation-right-of-reply-source.vercel.app"
    },
    {
      url: sig ? `https://citation-right-of-reply-writer.vercel.app/replies/${sig}.jsonld` : "https://citation-right-of-reply-writer.vercel.app/"
    }
  );
  res.status(200).json(review);
}
