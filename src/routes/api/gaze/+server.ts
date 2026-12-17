import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import {
  formatGazeFilename,
  type GazeFileSource,
  type GazeSessionReport,
  type SavedGazeFile
} from '#lib/eye-tracking/types';

const GAZE_DIR = resolve('data/gaze');
const STUDY_GAZE_DIR = resolve('../gaze');
const SAFE_FILENAME_RE = /^gaze-\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}\.json$/;
const READABLE_FILENAME_RE = /^[a-zA-Z0-9._-]+\.json$/;

async function listJsonDir(dir: string, source: GazeFileSource): Promise<SavedGazeFile[]> {
  try {
    const entries = await readdir(dir);
    const files: SavedGazeFile[] = [];
    for (const name of entries) {
      if (!READABLE_FILENAME_RE.test(name)) continue;
      const info = await stat(resolve(dir, name));
      if (!info.isFile()) continue;
      files.push({
        filename: name,
        sizeBytes: info.size,
        createdAt: info.mtime.toISOString(),
        source
      });
    }
    return files;
  } catch {
    return [];
  }
}

export const GET: RequestHandler = async ({ url }) => {
  try {
    const requestedFile = url.searchParams.get('file');
    if (requestedFile) {
      if (!READABLE_FILENAME_RE.test(requestedFile)) {
        return json({ error: 'Nombre de archivo no válido.' }, { status: 400 });
      }
      const sourceParam = url.searchParams.get('source');
      const baseDir = sourceParam === 'saved' ? GAZE_DIR : STUDY_GAZE_DIR;
      const candidate = resolve(baseDir, requestedFile);
      if (!candidate.startsWith(baseDir + sep)) {
        return json({ error: 'Ruta fuera del directorio permitido.' }, { status: 400 });
      }

      try {
        const raw = await readFile(candidate, 'utf8');
        const report = JSON.parse(raw) as GazeSessionReport;
        return json({ report, source: sourceParam === 'saved' ? 'saved' : 'study' });
      } catch {
        // Fallback: si no se indicó source, intentar también en data/gaze
        if (!sourceParam) {
          const fallback = resolve(GAZE_DIR, requestedFile);
          if (fallback.startsWith(GAZE_DIR + sep)) {
            const raw = await readFile(fallback, 'utf8');
            const report = JSON.parse(raw) as GazeSessionReport;
            return json({ report, source: 'saved' });
          }
        }
        return json({ error: `Archivo no encontrado: ${requestedFile}` }, { status: 404 });
      }
    }

    await mkdir(GAZE_DIR, { recursive: true });
    const [studyFiles, savedFiles] = await Promise.all([
      listJsonDir(STUDY_GAZE_DIR, 'study'),
      listJsonDir(GAZE_DIR, 'saved')
    ]);

    studyFiles.sort((a, b) => a.filename.localeCompare(b.filename));
    savedFiles.sort((a, b) => b.filename.localeCompare(a.filename));

    return json({ files: [...studyFiles, ...savedFiles] });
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
