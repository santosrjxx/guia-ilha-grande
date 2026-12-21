import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

const articles = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/articles' }),
  schema: z.object({
      title: z.string(),
      seoTitle: z.string().nullish(),
      slug: z
        .string()
        .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use apenas letras minúsculas, números e hífens')
        .nullish(),
      description: z.string(),
      silo: z.enum(['onde-comer', 'o-que-fazer', 'onde-ficar', 'guia-pratico']),
      heroImage: z.string().nullish(),
      heroImageAlt: z.string().nullish(),
      heroImageCredit: z.string().nullish(),
      ctaText: z.string().nullish(),
      // Dimensões reais da imagem (evita layout shift no hero do artigo, que é
      // renderizado responsivo sem object-fit). Padrão 16:9, igual às ilustrações
      // SVG do site — só precisa ser preenchido quando a imagem for uma foto com
      // outra proporção.
      heroImageWidth: z.number().int().positive().nullable().optional().transform((v) => v ?? 1200),
      heroImageHeight: z.number().int().positive().nullable().optional().transform((v) => v ?? 675),
      pubDate: z.coerce.date(),
      updatedDate: z.preprocess((v) => (v === '' ? undefined : v), z.coerce.date().nullish()),
      author: z.string().default('Equipe Guia Ilha Grande'),
      tags: z.array(z.string()).default([]),
      draft: z.boolean().default(false),
      popular: z.boolean().default(false),
      faq: z
        .array(
          z.object({
            question: z.string(),
            answer: z.string(),
          })
        )
        .nullish(),
      // Cards exibidos após o texto do artigo (recomendação de pousada/restaurante/hotel
      // e de produto sem preço) — campos estruturados em vez de HTML solto no corpo, porque
      // o editor de blocos do CMS (Sveltia) não reconhece de volta um bloco de HTML já salvo
      // como formulário editável ao reabrir o artigo (bug conhecido: github.com/sveltia/sveltia-cms/issues/410).
      estabelecimentos: z
        .array(
          z.object({
            tipo: z.enum(['pousada', 'restaurante', 'hotel']).default('pousada'),
            foto: z.string().nullish(),
            fotoAlt: z.string().nullish(),
            nome: z.string(),
            descricao: z.string(),
            mapsUrl: z.string().nullish(),
            bookingUrl: z.string().nullish(),
            instagramUrl: z.string().nullish(),
          })
        )
        .nullish(),
      produtos: z
        .array(
          z.object({
            foto: z.string(),
            fotoAlt: z.string().nullish(),
            selo: z.string().nullish(),
            nome: z.string(),
            porque: z.string(),
            lojas: z.array(
              z.object({
                provider: z.enum(['amazon', 'mercadoLivre', 'booking', 'rentcar', 'outro']).default('amazon'),
                label: z.string().default('Ver oferta'),
                url: z.string(),
              })
            ),
          })
        )
        .nullish(),
    }),
});

const pages = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/pages' }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
  }),
});

export const collections = { articles, pages };
