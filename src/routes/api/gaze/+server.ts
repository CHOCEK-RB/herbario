import { mkdir, readdir, stat, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { formatGazeFilename, type GazeSessionReport, type SavedGazeFile } from '#lib/eye-tracking/types';

const GAZE_DIR = resolve('data/gaze');
const SAFE_FILENAME_RE = /^gaze-\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}\.json$/;

export const GET: RequestHandler = async () => {
  try {
    await mkdir(GAZE_DIR, { recursive: true });
    const entries = await readdir(GAZE_DIR);
    const files: SavedGazeFile[] = [];

    for (const name of entries) {
      if (!name.endsWith('.json')) continue;
      const info = await stat(resolve(GAZE_DIR, name));
      files.push({
        filename: name,
        sizeBytes: info.size,
        createdAt: info.mtime.toISOString()
      });
    }

    files.sort((a, b) => b.filename.localeCompare(a.filename));
    return json({ files });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'No se pudieron listar los registros.';
    return json({ error: message, files: [] }, { status: 500 });
  }
};

export const POST: RequestHandler = async ({ request }) => {
  try {
    const body = (await request.json()) as {
      filename?: string;
      report?: GazeSessionReport;
    };

    if (!body?.report || typeof body.report !== 'object') {
      return json({ error: 'Falta el objeto report en el cuerpo de la petición.' }, { status: 400 });
    }

    const rawName = typeof body.filename === 'string' ? body.filename.trim() : '';
    const filename = SAFE_FILENAME_RE.test(rawName) ? rawName : formatGazeFilename();
    const report: GazeSessionReport = {
      ...body.report,
      filename
    };

    await mkdir(GAZE_DIR, { recursive: true });
    const targetPath = resolve(GAZE_DIR, filename);
    await writeFile(targetPath, JSON.stringify(report, null, 2), 'utf8');

    return json({
      ok: true,
      filename,
      relativePath: `data/gaze/${filename}`
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error al guardar el registro ocular.';
    return json({ error: message }, { status: 500 });
  }
};
