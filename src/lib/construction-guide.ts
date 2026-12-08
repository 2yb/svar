import { z } from "zod";

export const constructionGuideResponseSchema = z.object({
  answer: z.string().min(1).max(4000),
  nextSteps: z.array(z.string().min(1).max(500)).max(5),
  cautions: z.array(z.string().min(1).max(500)).max(5),
});

export type ConstructionGuideResponse = z.infer<
  typeof constructionGuideResponseSchema
>;
