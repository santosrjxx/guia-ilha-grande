// Agendamento de publicação real. Até agora `pubDate` no frontmatter dos .mdx era só
// decorativo (usado pra exibir "publicado em X" na página) — quem controla se o artigo
// aparece no site é o campo `draft` (true = escondido, false = visível), e esse campo só
// mudava na mão, no CMS. Este script fecha o ciclo: roda periodicamente via GitHub Action
// (.github/workflows/publish-scheduled.yml) e vira `draft: true` em `draft: false` pra todo
// artigo cujo `pubDate` já chegou — sem exigir nenhuma ação manual do editor não-técnico.
//
// Fuso horário: os valores de `pubDate` nos arquivos (ex: "2026-11-17T12:00:00") não trazem
// offset de timezone. Quem preenche esse campo no CMS é um editor brasileiro pensando em
// horário de Brasília, então tratamos esse valor como horário de Brasília (America/Sao_Paulo,
// UTC-3 fixo — o Brasil aboliu horário de verão em 2019, então não há DST pra considerar).
// Convertendo manualmente pra UTC (em vez de depender de `new Date(string)` + timezone da
// máquina que roda o script) o resultado fica determinístico seja lá qual for o TZ do runner
// do GitHub Actions.
import { readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ARTICLES_DIR = path.join(ROOT, 'src/content/articles');

const BRASILIA_OFFSET_HOURS = 3; // UTC-3, sem horário de verão

/**
 * Converte um valor de pubDate ("2026-11-17T12:00:00" ou "2026-11-17") interpretado como
 * horário de Brasília pro instante UTC equivalente, em milissegundos.
 * Retorna null se o formato não for reconhecido (não chuta data errada).
 */
function parsePubDateAsBrasilia(rawValue) {
  const value = rawValue.trim().replace(/^['"]|['"]$/g, '');
  const match = value.match(
    /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?$/
  );
  if (!match) return null;

  const [, year, month, day, hour = '00', minute = '00', second = '00'] = match;
  const utcMs = Date.UTC(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour) + BRASILIA_OFFSET_HOURS,
    Number(minute),
    Number(second)
  );
  return Number.isNaN(utcMs) ? null : utcMs;
}

/**
 * Extrai o bloco de frontmatter (entre o primeiro par de linhas "---") de um arquivo .mdx/.md.
 * Retorna null se o arquivo não começar com frontmatter YAML.
 */
function extractFrontmatter(raw) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return null;
  return { block: match[0], body: match[1] };
}

async function main() {
  let entries;
  try {
    entries = await readdir(ARTICLES_DIR);
  } catch (err) {
    console.error(`[publish-scheduled] não consegui ler ${ARTICLES_DIR}: ${err.message}`);
    process.exitCode = 1;
    return;
  }

  const articleFiles = entries.filter((f) => f.endsWith('.mdx') || f.endsWith('.md'));
  const now = Date.now();
  const published = [];
  const warnings = [];

  for (const file of articleFiles) {
    const filePath = path.join(ARTICLES_DIR, file);
    const raw = await readFile(filePath, 'utf8');

    const frontmatter = extractFrontmatter(raw);
    if (!frontmatter) {
      warnings.push(`${file}: sem frontmatter YAML reconhecível — ignorado.`);
      continue;
    }

    const draftMatch = frontmatter.body.match(/^draft:\s*(true|false)\s*$/m);
    if (!draftMatch || draftMatch[1] !== 'true') {
      continue; // já publicado, ou sem campo draft (default false no schema)
    }

    const pubDateMatch = frontmatter.body.match(/^pubDate:\s*(.+)$/m);
    if (!pubDateMatch) {
      warnings.push(`${file}: draft: true mas sem campo pubDate — ignorado.`);
      continue;
    }

    const scheduledUtcMs = parsePubDateAsBrasilia(pubDateMatch[1]);
    if (scheduledUtcMs === null) {
      warnings.push(`${file}: pubDate "${pubDateMatch[1].trim()}" em formato não reconhecido — ignorado.`);
      continue;
    }

    if (scheduledUtcMs > now) {
      continue; // ainda não chegou a hora
    }

    // Troca só a linha "draft: true" por "draft: false" dentro do bloco de frontmatter,
    // preservando todo o resto do arquivo (conteúdo e demais campos) intacto.
    const newFrontmatterBlock = frontmatter.block.replace(
      /^draft:\s*true\s*$/m,
      'draft: false'
    );
    const newRaw = raw.replace(frontmatter.block, newFrontmatterBlock);

    await writeFile(filePath, newRaw, 'utf8');
    published.push(file);
  }

  for (const warning of warnings) {
    console.warn(`[publish-scheduled] ${warning}`);
  }

  if (published.length === 0) {
    console.log('[publish-scheduled] nenhum artigo pendente.');
  } else {
    console.log(`[publish-scheduled] ${published.length} artigo(s) publicado(s):`);
    for (const file of published) {
      console.log(`  - ${file}`);
    }
  }
}

main();
