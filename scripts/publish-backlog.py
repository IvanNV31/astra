#!/usr/bin/env python3
"""Valida/renderiza el plan o actualiza exclusivamente issues existentes."""
import argparse
import json
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'specs/backlog.json'

def gh(*args, payload=None):
    result = subprocess.run(['gh', *args], input=None if payload is None else json.dumps(payload),
                            text=True, capture_output=True, check=True, timeout=60)
    return result.stdout.strip()

def in_scope(task):
    return task.get('status') != 'out-of-scope'

def validate(data):
    tasks = data['tasks']
    refs = {t['id']: t for t in tasks}
    assert len(refs) == len(tasks), 'IDs de backlog duplicados'
    assert len({t['issue'] for t in tasks}) == len(tasks), 'Números de issue duplicados'
    surfaces = set()
    for task in tasks:
        assert isinstance(task['issue'], int) and task['url'], 'Solo se permiten issues ya publicados'
        assert task['url'] == f"https://github.com/{data['repository']}/issues/{task['issue']}"
        if not in_scope(task):
            assert task['scopeNote'] and task['week'] is None
            continue
        assert task['week'] in (1, 2) and task['date'] and task['acceptance']
        for dependency in task['dependencies']:
            assert dependency in refs and in_scope(refs[dependency]), (task['id'], dependency)
        for screen in task['screens']:
            assert screen['id'] not in surfaces, screen['id']
            surfaces.add(screen['id'])
    visiting, complete = set(), set()
    def visit(key):
        assert key not in visiting, f'Ciclo de dependencias en {key}'
        if key in complete:
            return
        visiting.add(key)
        for dependency in refs[key]['dependencies']:
            visit(dependency)
        visiting.remove(key)
        complete.add(key)
    for task in tasks:
        if in_scope(task):
            visit(task['id'])
    return sum(in_scope(t) for t in tasks), len(surfaces)

def issue_body(task, tasks):
    if not in_scope(task):
        return f"Backlog ID: `{task['id']}`\n\n## Fuera de la entrega\n\n{task['scopeNote']}\n\nSe conserva el número para trazabilidad; no tiene milestone ni trabajo de entrega pendiente. Alcance confirmado por Iván el 30 de noviembre de 2026 en `specs/scope.md`.\n"
    refs = {t['id']: t for t in tasks}
    lines = [f"Backlog ID: `{task['id']}`", '', '## Objetivo', '', task['title'] + '.', '',
             f"Semana {task['week']} · Fecha objetivo: **{task['date']}** (Panamá).", '',
             '**Las dos semanas incluyen la aplicación funcional, backend, pruebas y despliegue. El wireframe es un avance de UI, no el criterio final de una feature.**', '',
             '## Criterios de aceptación', '']
    lines += ['- [ ] ' + criterion for criterion in task['acceptance']]
    if task['screens']:
        lines += ['', '## Pantallas y variantes', '']
        lines += [f"- `{s['id']}` · **{s['name']}**: {s['variants']}" for s in task['screens']]
    lines += ['', '## Dependencias', '']
    lines += [f"- {refs[d]['url']}" for d in task['dependencies']] or ['Sin dependencias previas.']
    lines += ['', '## Estado y alcance', '']
    if task.get('status') == 'in-review':
        lines.append('Implementación inicial en revisión en PR #61. No cerrar antes de verificar e integrar sus criterios.')
    if task.get('progressNote'):
        lines.append(task['progressNote'])
    lines += ['Calendario incluido. Cine, red social, administración y Mundial fuera de la entrega.',
              'Trabajar sobre los issues existentes; no crear tareas de sustitución. Replanificado el 30 de noviembre por corrección de alcance de Iván.',
              'Documentación: `specs/scope.md`, `specs/acceptance-criteria.md`, `specs/ui-plan.md` y `specs/backlog.json`.',
              'Cerrar mediante PR con pruebas/evidencia reales. No presentar datos de ejemplo como una integración terminada.']
    return '\n'.join(lines) + '\n'

def render_backlog(data):
    tasks = data['tasks']
    active = [t for t in tasks if in_scope(t)]
    excluded = [t for t in tasks if not in_scope(t)]
    lines = ['# Backlog de entrega funcional', '',
             f"**{len(active)} tareas dentro del alcance y {len(excluded)} fuera de la entrega.** Se conservan los {len(tasks)} números existentes, sin crear nuevos issues.", '',
             'Las dos semanas terminan con la app funcionando con datos reales, pruebas y despliegue. El primer wireframe es un avance parcial. Alcance: acceso, catálogo, notas, listas personales/compartidas, recomendaciones, PWA y calendario.', '']
    for milestone in data['milestones']:
        lines += [f"## {milestone['title']}", '', f"[Abrir milestone]({milestone['url']})", '',
                  '| ID | Issue | Fecha objetivo | Estado del plan |', '|---|---|---|---|']
        for task in sorted((t for t in active if t['week'] == milestone['week']), key=lambda t: (t['date'], t['issue'])):
            state = 'En revisión (PR #61)' if task['status'] == 'in-review' else 'Pendiente de criterios funcionales'
            lines.append(f"| {task['id']} | [#{task['issue']} · {task['title']}]({task['url']}) | {task['date']} | {state} |")
        lines.append('')
    lines += ['## Fuera de la entrega', '', '| Issue | Motivo |', '|---|---|']
    for task in excluded:
        lines.append(f"| [#{task['issue']}]({task['url']}) | {task['scopeNote']} |")
    lines += ['', '## Actualización segura', '',
              '`python3 scripts/publish-backlog.py --dry-run` valida IDs, alcance, referencias y dependencias, y renderiza esta tabla sin acceder a GitHub.',
              '`python3 scripts/publish-backlog.py --update-existing` modifica únicamente los números existentes y los dos milestones existentes. No contiene operaciones para crear issues o milestones.',
              'La columna de estado refleja la planificación documentada; el estado de integración de cada tarea se consulta en GitHub.']
    (ROOT / 'specs/backlog.md').write_text('\n'.join(lines) + '\n')

def publish_existing(data):
    repo = data['repository']
    metadata = json.loads(gh('repo', 'view', repo, '--json', 'nameWithOwner,viewerPermission'))
    assert metadata['nameWithOwner'] == repo and metadata['viewerPermission'] in ('ADMIN','MAINTAIN','WRITE')
    existing = json.loads(gh('issue','list','--repo',repo,'--state','all','--limit','250','--json','number,state,title'))
    remote_ids = {issue['number'] for issue in existing}
    assert {t['issue'] for t in data['tasks']} <= remote_ids, 'Falta un issue: se cancela sin crear ninguno.'
    colors = {'feature':'1D76DB','ui':'5319E7','backend':'006B75','infra':'006B75','test':'0E8A16','security':'B60205','planning':'D4C5F9','docs':'0075CA','out-of-scope':'CFD3D7'}
    labels = {item['name'] for item in json.loads(gh('label','list','--repo',repo,'--limit','100','--json','name'))}
    for name, color in colors.items():
        if name not in labels:
            gh('label','create',name,'--repo',repo,'--color',color,'--description',name)
    remote_milestones = json.loads(gh('api',f'repos/{repo}/milestones?state=all&per_page=100'))
    milestone_ids = {m['number'] for m in remote_milestones}
    assert {m['number'] for m in data['milestones']} <= milestone_ids, 'Falta un milestone: se cancela sin crear ninguno.'
    for milestone in data['milestones']:
        gh('api','--method','PATCH',f"repos/{repo}/milestones/{milestone['number']}",'--input','-',payload={
           'title':milestone['title'],'due_on':milestone['due'],
           'description':'Entrega funcional con datos reales, backend, pruebas y despliegue. Calendario incluido; cine, red social, administración y Mundial excluidos.'})
    for index, task in enumerate(data['tasks'], start=1):
        title = task['title'] if in_scope(task) else 'Fuera de alcance: ' + task['title'].removeprefix('Wireframe de ').removeprefix('Wireframe del ')
        payload = {'title':f"[{task['id']}] {title}",'body':issue_body(task,data['tasks']),
                   'labels':task['labels'],'milestone':data['milestones'][task['week']-1]['number'] if in_scope(task) else None}
        if not in_scope(task):
            payload.update(state='closed',state_reason='not_planned')
        gh('api','--method','PATCH',f"repos/{repo}/issues/{task['issue']}",'--input','-',payload=payload)
        if index % 10 == 0:
            print(f"Actualizados {index}/{len(data['tasks'])} issues existentes",flush=True)
    verified=json.loads(gh('issue','list','--repo',repo,'--state','all','--limit','250','--json','number,title,state,body,milestone,labels'))
    by_number={i['number']:i for i in verified}
    for task in data['tasks']:
        remote=by_number[task['issue']]
        assert set(task['labels']) == {label['name'] for label in remote['labels']}
        if in_scope(task):
            assert remote['milestone']['number'] == data['milestones'][task['week']-1]['number']
            assert 'Criterios de aceptación' in remote['body']
        else:
            assert remote['state']=='CLOSED' and remote['milestone'] is None
    assert {i['number'] for i in existing} == {i['number'] for i in verified}, 'Cambió el conjunto de issues durante la actualización.'
    print('Verificado: mismos issues; alcance, milestones, etiquetas y cierres actualizados.',flush=True)

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--dry-run',action='store_true')
    parser.add_argument('--update-existing',action='store_true')
    args=parser.parse_args()
    assert not (args.dry_run and args.update_existing)
    data=json.loads(DATA.read_text())
    active,surfaces=validate(data)
    render_backlog(data)
    print(f"Validado: {active} tareas en alcance, {len(data['tasks'])-active} fuera, {surfaces} superficies y dependencias sin ciclos.",flush=True)
    if args.update_existing:
        publish_existing(data)

if __name__=='__main__':
    main()
