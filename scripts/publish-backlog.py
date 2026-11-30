#!/usr/bin/env python3
"""Publica el backlog mediante gh, conservando IDs para evitar duplicados."""
import argparse
import json
from pathlib import Path
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'specs/backlog.json'

def gh(*args, payload=None):
    result = subprocess.run(['gh', *args], input=None if payload is None else json.dumps(payload),
                            text=True, capture_output=True, check=True, timeout=60)
    return result.stdout.strip()

def save(data):
    DATA.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n')

def issue_body(task, tasks):
    refs = {t['id']: t for t in tasks}
    lines = [f"Backlog ID: `{task['id']}`", '', '## Objetivo', '',
             'Construir la UI como wireframe navegable a partir del prototipo de Astra.'
             if task['screens'] else task['title'] + '.', '',
             f"Semana {task['week']} · Jornada sugerida: **{task['date']}** (America/Panama).",
             'Fecha de planificación; no indica trabajo realizado.', '', '## Superficies y variantes', '']
    lines.extend(f"- `{s['id']}` · **{s['name']}** ({s['kind']}): {s['variants']}" for s in task['screens'])
    if not task['screens']:
        lines.append('Tarea transversal del proyecto.')
    lines += ['', '## Criterios de aceptación', '']
    lines.extend('- [ ] ' + criterion for criterion in task['acceptance'])
    if task['screens']:
        lines += ['- [ ] Acceso desde el índice de revisión y navegación de producto cuando exista.',
                  '- [ ] Datos locales de prueba; representar carga, vacío, error y permisos cuando apliquen.',
                  '- [ ] Revisar móvil y escritorio, acción principal, volver y teclado; adjuntar evidencia al PR.']
    lines += ['', '## Referencia', '',
              'Prototipo local de solo lectura: `/Users/ivan/astra`. Implementación nueva, sin copiar archivos completos ni credenciales.']
    lines.extend('- `' + src + '`' for src in task['sources'])
    lines += ['', 'Inventario: `specs/screens.md`. Plan: `specs/ui-plan.md`.', '', '## Dependencias', '']
    lines.extend(f"- {refs[d]['url'] or d}" for d in task['dependencies'])
    if not task['dependencies']:
        lines.append('Sin dependencias previas.')
    lines += ['', '## Límite de esta fase', '',
              'Este issue representa UI y flujos simulados. Integraciones reales, backend y despliegue se planifican después.',
              'Trabajar en una rama y enlazar este issue en el PR. No marcarlo terminado hasta validar su resultado.']
    return '\n'.join(lines) + '\n'

def render_backlog(data):
    ts = data['tasks']
    count = sum(len(t['screens']) for t in ts)
    lines = ['# Backlog de wireframes', '',
             f"{len(ts)} issues planificados; {count} superficies identificadas mediante inspección estática. "
             'Las variantes se agrupan en el mismo issue. Los números de GitHub son la referencia para ramas y PRs.', '',
             'No se ha implementado ninguna pantalla durante la preparación de este backlog.', '']
    for m in data['milestones']:
        lines += [f"## {m['title']}", '',
                  f"[Abrir milestone]({m['url']})" if m.get('url') else 'Pendiente de publicar.', '',
                  '| ID | Issue | Fecha sugerida | Superficies |', '|---|---|---|---|']
        for t in ts:
            if t['week'] != m['week']:
                continue
            title = t['title']
            link = f"[#{t['issue']} · {title}]({t['url']})" if t['url'] else title
            lines.append(f"| {t['id']} | {link} | {t['date']} | {', '.join(s['id'] for s in t['screens']) or 'Transversal'} |")
        lines.append('')
    lines += ['## Reproducibilidad', '',
              '`specs/backlog.json` contiene el plan y las referencias devueltas por GitHub. '
              '`python3 scripts/publish-backlog.py --dry-run` valida el plan y renderiza esta tabla sin acceder a la red. '
              'La publicación utiliza GitHub CLI autenticado, conserva los issues existentes con el mismo ID y puede reanudarse sin duplicarlos.', '',
              'La planificación visual completa no implica que todos estos módulos formen parte del backend final.']
    (ROOT / 'specs/backlog.md').write_text('\n'.join(lines) + '\n')

def validate(data):
    tasks = data['tasks']
    known = set()
    surfaces = set()
    for task in tasks:
        assert task['id'] not in known
        assert set(task['dependencies']).issubset(known), task['id']
        known.add(task['id'])
        assert task['week'] in (1, 2)
        assert task['acceptance']
        assert task['sources']
        for screen in task['screens']:
            assert screen['id'] not in surfaces
            surfaces.add(screen['id'])
    return len(tasks), len(surfaces)

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--dry-run', action='store_true')
    args = parser.parse_args()
    data = json.loads(DATA.read_text())
    task_count, surface_count = validate(data)
    if args.dry_run:
        for task in data['tasks']:
            assert issue_body(task, data['tasks'])
        render_backlog(data)
        print(f'Validado: {task_count} issues, {surface_count} superficies, dependencias ordenadas.', flush=True)
        return
    repo = data['repository']
    # Esta consulta debe terminar correctamente antes de permitir cualquier escritura.
    metadata = json.loads(gh('repo', 'view', repo, '--json', 'nameWithOwner,viewerPermission'))
    assert metadata['nameWithOwner'] == repo
    assert metadata['viewerPermission'] in ('ADMIN', 'MAINTAIN', 'WRITE')
    labels = {'feature': ('1D76DB','Nueva capacidad'), 'ui': ('5319E7','Interfaz de usuario'),
              'wireframe': ('BFD4F2','UI navegable con datos de prueba'), 'infra': ('006B75','Base técnica y CI'),
              'planning': ('D4C5F9','Inventario y planificación'), 'docs': ('0075CA','Documentación'),
              'test': ('0E8A16','Validación y pruebas')}
    existing_labels = {x['name'] for x in json.loads(gh('label', 'list', '--repo', repo, '--limit', '100', '--json', 'name'))}
    for name, (color, description) in labels.items():
        if name not in existing_labels:
            gh('label', 'create', name, '--repo', repo, '--color', color, '--description', description)
    milestones = json.loads(gh('api', f'repos/{repo}/milestones?state=all&per_page=100'))
    for milestone in data['milestones']:
        result = next((x for x in milestones if x['title'] == milestone['title']), None)
        if result is None:
            result = json.loads(gh('api', '--method', 'POST', f'repos/{repo}/milestones', '--input', '-', payload={
                'title': milestone['title'], 'due_on': milestone['due'],
                'description': 'Wireframe con fixtures locales. Las fechas son de planificación; no se incluyen integraciones reales.'}))
        milestone.update(number=result['number'], url=result['html_url'])
        save(data)
    existing = json.loads(gh('issue', 'list', '--repo', repo, '--state', 'all', '--limit', '250', '--json', 'number,title,url'))
    for index, task in enumerate(data['tasks'], start=1):
        matches = [x for x in existing if x['title'].startswith(f"[{task['id']}] ")]
        if len(matches) > 1:
            raise RuntimeError(f"ID duplicado en GitHub: {task['id']}")
        if matches:
            result = matches[0]
        else:
            with tempfile.TemporaryDirectory(prefix='astra-issue-') as folder:
                body_path = Path(folder) / 'body.md'
                body_path.write_text(issue_body(task, data['tasks']))
                args = ['issue', 'create', '--repo', repo, '--title', f"[{task['id']}] {task['title']}",
                        '--body-file', str(body_path), '--milestone', data['milestones'][task['week']-1]['title']]
                for label in task['labels']:
                    args.extend(['--label', label])
                url = gh(*args).splitlines()[-1]
                result = {'number':int(url.rstrip('/').split('/')[-1]), 'url':url, 'title':f"[{task['id']}] {task['title']}"}
                existing.append(result)
        task.update(issue=result['number'], url=result['url'])
        save(data)
        render_backlog(data)
        print(f"{index}/{task_count} {task['id']} {task['url']}", flush=True)
    verified = json.loads(gh('issue', 'list', '--repo', repo, '--state', 'all', '--limit', '250', '--json', 'number,title,milestone,labels'))
    for task in data['tasks']:
        remote = next(x for x in verified if x['number'] == task['issue'])
        assert remote['title'] == f"[{task['id']}] {task['title']}"
        assert remote['milestone']['title'] == data['milestones'][task['week']-1]['title']
        assert set(task['labels']).issubset({label['name'] for label in remote['labels']})
    print(f'VERIFICADO: {task_count} issues, dos milestones y etiquetas correctas.', flush=True)

if __name__ == '__main__':
    main()
