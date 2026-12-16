import createMDX from "@next/mdx";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

// Narration lives in MDX under /content and compiles at build time: math through KaTeX, code through
// Shiki. Plugins are named as strings so Turbopack can load them (functions can't cross into Rust).
const withMDX = createMDX({
  options: {
    // Only $$…$$ is math, so prices like $500,000 in the prose stay text.
    remarkPlugins: [["remark-math", { singleDollarTextMath: false }]],
    rehypePlugins: [
      ["rehype-katex", { strict: true, throwOnError: true }],
      ["rehype-pretty-code", { theme: "github-dark-dimmed", keepBackground: false }],
    ],
  },
});

export default withMDX(nextConfig);
