import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

const blog = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/blog' }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    date: z.coerce.date(),
    // 'journal-club' = a read of the literature. 'workbench' = something I built
    // (agents, harnesses, tooling). The category drives the card colour and chip.
    category: z.enum(['journal-club', 'workbench']).default('journal-club'),
    updated: z.coerce.date().optional(),
    tags: z.array(z.string()).default([]),
    papers: z
      .array(
        z.object({
          title: z.string(),
          authors: z.string().optional(),
          venue: z.string().optional(),
          year: z.union([z.string(), z.number()]).optional(),
          url: z.string().optional(),
        })
      )
      .default([]),
    readingTime: z.string().optional(),
    draft: z.boolean().default(false),
    heroKicker: z.string().optional(),
    // The preview on the blog index's featured card: an image or a looping video (.mp4/.webm)
    // with an optional poster. Without it, the card uses the first video or image in the post.
    hero: z.string().optional(),
    heroPoster: z.string().optional(),
  }),
});

export const collections = { blog };
