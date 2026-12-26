import { ORG, DATA_REPO, BOARD } from './config.js'

const KEY = 'relay-token', app = document.getElementById('app'), GH = 'https://github.com'
const DATA = `${ORG}/${DATA_REPO}`, BOARD_URL = `${GH}/orgs/${ORG}/projects/${BOARD}`
const TOKEN_URL = `${GH}/settings/personal-access-tokens/new?` + new URLSearchParams(
  { name: 'Relay', target_name: ORG, expires_in: 180, contents: 'read', actions: 'write' })

class HttpError extends Error { constructor(status, message) { super(message); this.status = status } }

async function github(path, { raw, ...options } = {}) {
  let res
  try {
    res = await fetch(`https://api.github.com/${path}`, { cache: 'no-store', ...options, headers: {
      authorization: `Bearer ${localStorage.getItem(KEY)}`, accept: `application/vnd.github${raw ? '.raw' : ''}+json` } })
  } catch { throw new Error('Could not reach GitHub. Check your connection and try again.') }
  if (res.status === 401) { signIn('GitHub did not accept that token. It may have expired.'); throw new HttpError(401, 'Signed out') }
  if (!res.ok) throw new HttpError(res.status, `GitHub answered with an error (${res.status}).`)
  return res.json()
}

/** Make an element. Text is always added as text, never as HTML. */
function h(tag, props = {}, ...children) {
  const el = Object.assign(document.createElement(tag), props)
  el.append(...children.flat().filter(c => c || c === 0))
  return el
}
const link = (href, text, className = '') =>
  /^https?:\/\//.test(href) ? h('a', { href, target: '_blank', rel: 'noreferrer', className }, text) : null

function signIn(problem) {
  localStorage.removeItem(KEY)
  const input = h('input', { type: 'password', required: true, autocomplete: 'off', placeholder: 'github_pat_…', id: 'token' })
  const button = h('button', { className: 'primary' }, 'Sign in')
  const form = h('form', { className: 'sign-in', onsubmit: e => { e.preventDefault(); localStorage.setItem(KEY, input.value.trim()); start() } },
    h('h1', {}, 'Relay'),
    h('p', {}, 'Relay reads your projects from GitHub, so it needs a GitHub token. You do this once per browser.'),
    h('ol', {},
      h('li', {}, link(TOKEN_URL, 'Create a token on GitHub'), '. The name and permissions are filled in.'),
      h('li', {}, 'Under Repository access, choose ', h('b', {}, 'All repositories'), ', then generate and copy it.'),
      h('li', {}, 'Paste it here.')),
    h('label', { htmlFor: 'token' }, 'GitHub token'), h('div', { className: 'row' }, input, button),
    problem && h('p', { className: 'error', role: 'alert' }, problem),
    h('p', { className: 'meta' }, 'The token is kept in this browser and sent only to GitHub.'))
  app.replaceChildren(form)
}

async function savedVersion(repo) {
  try { return await github(`repos/${repo}/contents/artifact/snapshot.json`, { raw: true }) }
  catch (e) { if (e.status === 404) return null; throw e }
}

/** Run the snapshot workflow for one repo and wait for it to finish. */
async function saveLatest(repo) {
  const actions = `repos/${DATA}/actions`
  let run
  try {
    run = await github(`${actions}/workflows/snapshot.yml/dispatches`, { method: 'POST', body: JSON.stringify({ ref: 'main', inputs: { repo }, return_run_details: true }) })
  } catch (e) {
    if (e.status === 403 || e.status === 404) throw new Error('Your token can’t start a save. It needs the Actions: read and write permission.')
    throw e
  }
  for (const end = Date.now() + 180_000; Date.now() < end;) {
    await new Promise(r => setTimeout(r, 3000))
    const { status, conclusion } = await github(`${actions}/runs/${run.workflow_run_id}`)
    if (status !== 'completed') continue
    if (conclusion === 'success') return
    throw Object.assign(new Error('The code was not saved.'), { url: run.html_url })
  }
  throw Object.assign(new Error('GitHub is taking longer than usual.'), { url: run.html_url })
}

function codeCell(project) {
  const cell = h('td', { className: 'code' })
  if (!project.repo || !project.artifact) return cell
  const version = h('span', { className: 'meta' }, 'Checking'), note = h('span', { className: 'meta note', role: 'status' })
  const button = h('button', { className: 'small', ariaLabel: `Save latest code of ${project.name}` }, 'Save latest')
  let saved
  const show = async () => {
    saved = await savedVersion(project.repo)
    version.replaceChildren(saved
      ? link(`${GH}/${project.repo}/commits/HEAD/artifact`, 'Published ' + new Date(saved.published).toLocaleString('en', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }))
      : 'Not saved yet')
    version.title = saved ? 'See saved versions on GitHub' : ''
    return saved?.version
  }
  button.onclick = async () => {
    const before = saved?.version
    button.disabled = true; button.textContent = 'Saving, up to a minute'; note.className = 'meta note'; note.replaceChildren()
    try {
      await saveLatest(project.repo)
      note.textContent = await show() === before ? 'Already up to date.' : 'Saved the latest version.'
      if (saved?.missing?.length) note.textContent += ` Could not download: ${saved.missing.join(', ')}`
    } catch (e) {
      note.className = 'error note'
      note.replaceChildren(e.message, ...(e.url ? [' ', link(e.url, 'See details')] : []))
    }
    button.disabled = false; button.textContent = 'Save latest'
  }
  show().catch(() => { version.textContent = 'Could not check' })
  cell.append(version, button, note)
  return cell
}

function row(p, repo) {
  const links = [
    p.artifact && link(p.artifact, 'Artifact'), p.repo && link(`${GH}/${p.repo}`, 'GitHub'),
    repo?.homepage && link(repo.homepage, 'Live'), ...(p.links ?? []).map(l => link(l.url, l.label))]
  const ideas = p.repo
    ? [repo?.open_issues_count > 0 && link(`${GH}/${p.repo}/issues`, `${repo.open_issues_count} open`),
      link(`${GH}/${p.repo}/issues/new?projects=${ORG}/${BOARD}`, 'Add idea')]
    : [link(BOARD_URL, 'Add on board')]
  const description = repo?.description || p.description
  const tr = h('tr', {},
    h('th', { scope: 'row' }, h('strong', {}, p.name), description && h('p', { className: 'meta' }, description),
      p.repo && !repo && h('p', { className: 'error' }, 'Your token has no access to this repo.')),
    h('td', { className: 'vital' }, p.vital), h('td', {}, h('div', { className: 'links' }, links)), codeCell(p),
    h('td', {}, h('div', { className: 'links' }, ideas)))
  tr.dataset.text = [p.name, description, p.vital, p.repo].join(' ').toLowerCase()
  return tr
}

async function start() {
  if (!localStorage.getItem(KEY)) return signIn()
  app.replaceChildren(h('p', { className: 'blank' }, 'Loading projects'))
  try {
    const [projects, repos] = await Promise.all([
      github(`repos/${DATA}/contents/artifacts.json`, { raw: true }), github(`orgs/${ORG}/repos?per_page=100`)])
    const byName = new Map(repos.map(r => [r.full_name, r]))
    const rows = projects.map(p => row(p, byName.get(p.repo)))
    const empty = h('p', { className: 'blank', hidden: true }, 'No projects match that search.')
    const search = h('input', { type: 'search', placeholder: 'Search projects', ariaLabel: 'Search projects', oninput: () => {
      const q = search.value.trim().toLowerCase()
      for (const r of rows) r.hidden = !r.dataset.text.includes(q)
      empty.hidden = rows.some(r => !r.hidden)
    } })
    app.replaceChildren(
      h('header', {}, h('h1', {}, 'Relay'), search, h('nav', {},
        link(BOARD_URL, 'Ideas board'), link(`${GH}/${DATA}/edit/main/artifacts.json`, 'Edit projects'),
        h('button', { className: 'text', onclick: () => signIn() }, 'Sign out'))),
      h('table', {}, h('thead', {}, h('tr', {}, ['Project', 'VITAL', 'Links', 'Saved code', 'Ideas'].map(t => h('th', { scope: 'col' }, t)))), h('tbody', {}, rows)), empty)
  } catch (e) {
    if (e.status === 401) return
    if (e.status === 403 || e.status === 404) return signIn(`That token can’t read the ${DATA_REPO} repo. Check that it belongs to ${ORG}, covers all repositories, and has been approved.`)
    app.replaceChildren(h('div', { className: 'blank' }, h('p', { className: 'error', role: 'alert' }, e instanceof SyntaxError ? 'artifacts.json has a typing mistake, so it can’t be read.' : e.message),
      h('button', { onclick: start }, 'Try again'), e instanceof SyntaxError && link(`${GH}/${DATA}/edit/main/artifacts.json`, 'Fix the file')))
  }
}
start()
