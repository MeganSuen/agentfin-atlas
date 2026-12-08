"""Read the approved FINAL package and run its reference implementation."""
import hashlib
import io
import json
from pathlib import Path
import sys
from types import ModuleType
from contextlib import redirect_stdout

try:
    from jsonschema import Draft202012Validator, FormatChecker, ValidationError
except ImportError:
    if __name__ != '__main__':
        raise
    print(json.dumps({'code': 'KB_PYTHON_DEPENDENCIES'}))
    sys.exit(0)


class Rejected(Exception):
    pass


def require(ok, reason):
    if not ok:
        raise Rejected(reason)


def read(base, relative):
    part = Path(relative)
    require(not part.is_absolute() and '..' not in part.parts, 'path')
    path = base / part
    require(path.resolve() == path and path.is_file(), 'path')
    return path.read_bytes()


def decode(raw):
    return json.loads(raw)


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def snapshot(root, expected):
    require(root.resolve() == root and root.is_dir(), 'root')
    read(root, 'AGENTS.md')
    read(root, 'INDEX.md')
    current_raw = read(root, 'CURRENT.json')
    current = decode(current_raw)
    catalog = decode(read(root, 'KNOWLEDGE_CATALOG.json'))
    record = next((row for row in catalog['packages'] if row.get('package_id') == 'shanghai-tech-bank'), None)
    require(record is not None, 'identity')
    version = current['knowledge_version']
    version_dir = Path(current['version_path'])
    require(version_dir.parent == Path('releases') and version_dir.name == version, 'version_path')
    relative = (version_dir / 'manifest.json').as_posix()
    require(current['manifest'] == record['manifest'] == relative, 'manifest_path')
    pack = root / version_dir
    raw = read(root, relative)
    sha = digest(raw)
    require(sha == current['manifest_sha256'] == record['manifest_sha256'], 'manifest_hash')
    require(expected is None or expected == sha, 'snapshot_changed')
    manifest = decode(raw)
    require(record['current_version'] == manifest['knowledge_version'] == version, 'version')
    require(manifest['package_id'] == record['package_id'] and manifest['bank'] == '上海科技银行', 'identity')
    for key in ('schema_version', 'consume_scope', 'publication_status', 'stage'):
        require(current[key] == record[key] == manifest[key], 'metadata')
    require(manifest['consume_scope'] == 'owner_authorized_local_projects_read_only' and
            manifest['publication_status'] == 'approved_for_scope' and manifest['stage'] == 'local_validated', 'permission')
    blobs = {}
    for row in manifest['files']:
        key = row['path']
        require(key not in blobs, 'duplicate_file')
        blob = read(pack, key)
        require(len(blob) == row['bytes'] and digest(blob) == row['sha256'], 'file_hash')
        blobs[key] = blob
    require(all(not p.is_symlink() for p in pack.rglob('*')), 'symlink')
    require({p.relative_to(pack).as_posix() for p in pack.rglob('*') if p.is_file()}
            == set(blobs) | {'manifest.json'}, 'file_set')
    for key in ('integration/README.md', 'integration/legacy-crosswalk.json', 'retrieval/index.json'):
        require(key in blobs, 'required_file')
    schemas = {}
    for key in ('knowledge', 'match-input', 'match-output'):
        schema = decode(blobs[f'schemas/{key}.schema.json'])
        Draft202012Validator.check_schema(schema)
        schemas[key] = Draft202012Validator(schema, format_checker=FormatChecker())
    knowledge = decode(blobs['data/knowledge.json'])
    schemas['knowledge'].validate(knowledge)
    require(knowledge['bank'] == manifest['bank'] and knowledge['knowledge_version'] == version and
            knowledge['schema_version'] == manifest['schema_version'], 'knowledge_identity')
    signals = decode(blobs['data/signals.json'])['signals']
    conditions = decode(blobs['data/conditions.json'])['keys']
    audit = decode(blobs['data/gate-audit.json'])
    candidates = {x['id']: x for x in knowledge['products'] + knowledge['services']}
    require({x['candidate'] for x in audit} == set(candidates), 'gate_audit')
    require(all(row['gate'] == candidates[row['candidate']]['gate_policy'] for row in audit), 'gate_audit')
    require(read(root, 'CURRENT.json') == current_raw, 'snapshot_changed')
    return {
        'pack': pack, 'blobs': blobs, 'knowledge': knowledge, 'signals': signals, 'conditions': conditions,
        'schemas': schemas, 'candidates': candidates, 'identity': {
            'bank': manifest['bank'], 'packageId': manifest['package_id'], 'knowledgeVersion': version,
            'schemaVersion': manifest['schema_version'], 'manifestSha256': sha, 'filesVerified': len(blobs)
        },
    }


def run_module(context, relative):
    # Only the two fixed entry points from the verified manifest can be loaded.
    require(relative in {'tests/match.py', 'retrieval/search.py'}, 'module')
    path = context['pack'] / relative
    require(read(context['pack'], relative) == context['blobs'][relative], 'snapshot_changed')
    module = ModuleType('_simbank_reference')
    module.__file__ = str(path)
    exec(compile(context['blobs'][relative], str(path), 'exec'), module.__dict__)
    return module


def fixture(context, identifier):
    require(isinstance(identifier, str) and len(identifier) <= 120, 'fixture')
    for key, raw in context['blobs'].items():
        if key == 'tests/fixtures.json' or (key.startswith('tests/fixtures-v') and key.endswith('.json')):
            case = next((row for row in decode(raw) if row['id'] == identifier), None)
            if case:
                return case['input']
    raise Rejected('fixture')


def professional_context(context, search, chunks, query, rows, task):
    hits = search.search(chunks, query[:320], 4) if query else {}
    by_id = {chunk['id']: chunk for chunk in chunks}
    methods = {item['id']: item for item in context['knowledge']['methods']}
    cases = {item['id']: item for item in context['knowledge']['cases']}
    module_passages = []
    terms = search.terms(query)
    for hit in hits.get('module', [])[:3]:
        chunk = by_id[hit['chunk_id']]
        section = chunk['title']
        segments = []
        for line in chunk['text'].splitlines():
            line = line.strip()
            if line.startswith('#'):
                section = line.lstrip('#').strip()
            elif len(line) > 24 and not line.startswith(('| ---', '[')):
                segments.append((section, line.strip('|').replace(' | ', '；').strip()))
        relevant = sorted(segments, key=lambda item: len(terms & search.terms(' '.join(item))), reverse=True)
        bounded = [{'section': head, 'text': line} for head, line in relevant[:3] if len(line) <= 440]
        if not bounded:
            continue
        modules_path = 'handbook/' + hit['id'].rsplit('-', 1)[-1] + '.md'
        module_passages.append({'id': hit['id'], 'locator': modules_path if modules_path in context['blobs'] else hit['chunk_id'],
                                'sections': bounded})
    ids = {r['candidate'] for r in rows}
    case_order = sorted(hits.get('cases', []), key=lambda h: (
        not bool(ids & set(cases[h['id']]['product_ids'] + cases[h['id']]['service_ids'])), -h['score']))
    task_method = {'region_outreach': 'FK-M-region', 'community_visit': 'FK-M-channel',
                   'industry_visit': 'FK-M-chain', 'company_visit': 'FK-M-visit'}.get(task)
    method_ids = list(dict.fromkeys([task_method, *(h['id'] for h in hits.get('methods', []))]))
    return hits, {
        'modules': module_passages,
        'methods': [methods[key] for key in method_ids if key in methods][:3],
        'cases': [cases[h['id']] for h in case_order if h['id'] in cases][:3],
    }

def execute(context, request):
    identity = context['identity']
    if request['operation'] == 'inspect':
        match_schema = decode(context['blobs']['schemas/match-input.schema.json'])['properties']
        return {'identity': identity, 'signalKeys': list(context['signals']), 'conditionKeys': list(context['conditions']),
                'stageKeys': [key for key in match_schema['stage']['enum'] if key is not None],
                'preferenceKeys': match_schema['financing_preference']['enum']}
    require(request.get('manifest') == identity['manifestSha256'], 'snapshot_changed')
    require(request['operation'] in {'evaluate', 'fixture'}, 'operation')
    matcher = run_module(context, 'tests/match.py')
    search = run_module(context, 'retrieval/search.py')
    chunks = decode(context['blobs']['retrieval/chunks.json'])
    entries = ([{'id': 'synthetic', 'input': fixture(context, request['fixture']), 'query': request['query']}]
               if request['operation'] == 'fixture' else request['entries'])
    require(isinstance(entries, list) and len(entries) <= 12, 'batch_size')
    sources = {row['id']: row for row in context['knowledge']['sources']}
    rules = {row['id'] for row in context['knowledge']['rules']}
    result = []
    for entry in entries:
        payload = entry['input']
        context['schemas']['match-input'].validate(payload)
        require(set(payload['signals']).issubset(context['signals']), 'signal_reference')
        require(set(payload['evidence']).issubset(set(context['conditions'])|set(context['knowledge']['condition_aliases'])),
                'condition_reference')
        rows = matcher.match(context['knowledge'], payload)
        context['schemas']['match-output'].validate(rows)
        references = set()
        for row in rows:
            require(row['candidate'] in context['candidates'] and row['scope'] == payload.get('scope'), 'candidate_reference')
            require({row['rule_id'], *row['triggered_rule_ids'], *row['applicable_rule_ids']}.issubset(rules), 'rule_reference')
            require(set(row['alternatives_to_verify'] + row['handoff']).issubset(context['candidates']), 'candidate_reference')
            references.update(row['source_ids'])
            for route in row['path_diagnostics']:
                require(route['rule_id'] in rules, 'rule_reference')
                references.update(route['source_ids'])
            references.update(context['candidates'][row['candidate']]['source_ids'])
        require(references.issubset(sources), 'source_reference')
        units = matcher.opportunity_units(rows)
        require(sum(unit['net_gap_count'] for unit in units) <= 1, 'duplicate_gap')
        require(len({row['candidate'] for row in rows}) == len(rows), 'duplicate_candidate')
        hits, professional = professional_context(context, search, chunks, entry['query'], rows, entry.get('task'))
        result.append({
            'id': entry['id'], 'rows': rows, 'units': units, 'retrieval': hits, 'professional': professional,
            'sources': [sources[sid] for sid in sorted(references)],
            'profiles': {row['candidate']: {
                'class': context['candidates'][row['candidate']].get('entity_class', 'service'),
                'instrument': context['candidates'][row['candidate']]['mechanism_type'],
                'status': context['candidates'][row['candidate']].get('status'),
                **{key: context['candidates'][row['candidate']].get(key) for key in
                   ('uses', 'mechanism', 'action', 'operating_design', 'conditions', 'risks', 'offer_relations',
                    'actions', 'boundary', 'deliverable', 'gate_policy')},
            } for row in rows},
            'conditionLabels': {key: value['definition'] for key, value in context['conditions'].items()
                                if any(key in row['evidence_status'] for row in rows)},
        })
    return {'identity': identity, 'results': result}


def main():
    try:
        request = decode(sys.stdin.buffer.read(256_001))
        with redirect_stdout(io.StringIO()):
            result = execute(snapshot(Path(sys.argv[1]), request.get('manifest')), request)
        print(json.dumps({'result': result}, ensure_ascii=False))
    except Rejected as error:
        print(json.dumps({'code': 'KB_' + str(error).upper()}))
    except ValidationError:
        print(json.dumps({'code': 'KB_SCHEMA_INVALID'}))
    except (KeyError, TypeError, ValueError, OSError, RuntimeError):
        print(json.dumps({'code': 'KB_UNAVAILABLE'}))


if __name__ == '__main__':
    main()
