const screen = document.querySelector('#screen');
const notice = document.querySelector('#notice');

async function api(path, { method = 'GET', body } = {}) {
  const response = await fetch(`/api${path}`, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  // fetch resolves on 400/404/409. We MUST check ok manually.
  if (response.status === 204) return null; // 204 has no JSON body
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || `Request failed (${response.status})`);
    error.details = data.details;
    throw error;
  }
  return data;
}

function el(tag, { text, className, href, type, value } = {}) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  if (href) node.href = href;
  if (type) node.type = type;
  if (value !== undefined) node.value = value;
  return node;
}

function button(text, action, className = 'btn subtle') {
  const item = el('button', { text, className, type: 'button' });
  item.addEventListener('click', () => safely(() => action(item)));
  return item;
}

function field(labelText, input) {
  const wrapper = el('label', { className: 'field' });
  wrapper.append(el('span', { text: labelText }), input);
  return wrapper;
}

function textInput(value = '', placeholder = '') {
  const input = el('input', { value, type: 'text' });
  input.placeholder = placeholder;
  return input;
}

function selectInput(items, selectedId, placeholder = 'Select a scene') {
  const select = el('select');
  const first = el('option', { text: placeholder, value: '' });
  select.append(first);
  for (const item of items) select.append(el('option', { text: `${item.title} (#${item.id})`, value: String(item.id) }));
  select.value = selectedId == null ? '' : String(selectedId);
  return select;
}

function flash(text, error = false) {
  notice.textContent = text;
  notice.className = `notice visible${error ? ' error' : ''}`;
  // Persistent until next event so errors can be read, not a disappearing toast.
}
function clearFlash() { notice.className = 'notice'; notice.textContent = ''; }

async function safely(action) {
  try { await action(); }
  catch (error) {
    console.error(error);
    flash(error.message, true);
  }
}

async function page(load) {
  clearFlash();
  screen.setAttribute('aria-busy', 'true');
  screen.replaceChildren(el('p', { text: 'Loading…', className: 'loading' }));
  try { await load(); }
  catch (error) {
    screen.replaceChildren(el('p', { text: `Could not load page: ${error.message}`, className: 'error-list' }));
  } finally { screen.setAttribute('aria-busy', 'false'); }
}
function header(title, description, back = '#stories') {
  const div = el('div', { className: 'page-head' });
  div.append(el('a', { href: back, text: '← Back', className: 'breadcrumb' }), el('h1', { text: title }), el('p', { text: description }));
  return div;
}
function panel(title) {
  const section = el('section', { className: 'panel' });
  section.append(el('h2', { text: title }));
  return section;
}
function statusBadge(published) { return el('span', { text: published ? 'Published' : 'Draft', className: `badge${published ? ' published' : ''}` }); }
function navigate(hash) { if (location.hash === hash) void route(); else location.hash = hash; }

let currentPage = 1;
async function storiesPage() {
  screen.replaceChildren(header('Your branching stories', 'Create a story, connect scenes, then play it.'));
  const create = panel('Create a new story');
  const createForm = el('form');
  const title = textInput('', 'e.g. The Locked Library');
  title.required = true;
  title.maxLength = 200;
  const summary = textInput('', 'A short description');
  const createAction = el('button', { text: 'Create story', className: 'btn primary' });
  createAction.type = 'submit';
  createForm.append(field('Story title', title), field('Summary', summary), createAction);
  createForm.addEventListener('submit', event => {
    event.preventDefault();
    void safely(async () => {
      createAction.disabled = true;
      try {
        const story = await api('/stories', { method: 'POST', body: { title: title.value, summary: summary.value } });
        navigate(`#story/${story.id}`);
      } finally { createAction.disabled = false; }
    });
  });
  create.append(createForm);
  const list = panel('Stories');
  const controls = el('div', { className: 'row' });
  const q = textInput('', 'Search story titles');
  q.setAttribute('aria-label', 'Search story titles');
  const filter = el('select');
  filter.setAttribute('aria-label', 'Published status');
  for (const [value, name] of [['', 'All stories'], ['true', 'Published'], ['false', 'Drafts']]) filter.append(el('option', { text: name, value }));
  const result = el('div');
  const pagination = el('div', { className: 'row' });
  controls.append(q, filter, button('Search', () => { currentPage = 1; return loadItems(); }));
  list.append(controls, result, pagination);
  screen.append(create, list);

  async function loadItems() {
    result.replaceChildren(el('p', { text: 'Loading stories…', className: 'loading' }));
    const params = new URLSearchParams({ page: String(currentPage), perPage: '10' });
    if (q.value.trim()) params.set('q', q.value.trim());
    if (filter.value) params.set('published', filter.value);
    try {
      const response = await api(`/stories?${params}`);
      result.replaceChildren();
      if (!response.items.length) result.append(el('div', { text: 'No stories found. Create your first story above.', className: 'empty' }));
      for (const story of response.items) {
        const card = el('article', { className: 'card' });
        const body = el('div', { className: 'card-content' });
        body.append(el('h3', { text: story.title }), el('p', { text: story.summary || 'No summary yet', className: 'muted' }), statusBadge(story.published));
        const actions = el('div', { className: 'actions' });
        actions.append(el('a', { href: `#story/${story.id}`, text: 'Edit story', className: 'btn subtle' }));
        if (story.published) actions.append(button('Play', async btn => {
          btn.disabled = true;
          try { const play = await api('/plays', { method: 'POST', body: { storyId: story.id } }); navigate(`#play/${play.id}`); }
          finally { btn.disabled = false; }
        }, 'btn primary'));
        card.append(body, actions);
        result.append(card);
      }
      pagination.replaceChildren(
        button('← Previous', async () => { currentPage -= 1; await loadItems(); }),
        el('span', { text: `Page ${response.page} of ${Math.max(1, response.totalPages)} (${response.total} stories)`, className: 'muted' }),
        button('Next →', async () => { currentPage += 1; await loadItems(); }),
      );
      pagination.firstChild.disabled = currentPage <= 1;
      pagination.lastChild.disabled = currentPage >= response.totalPages;
    } catch (error) {
      result.replaceChildren(el('p', { text: `Cannot load stories: ${error.message}`, className: 'error-list' }));
    }
  }
  q.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); currentPage = 1; void loadItems(); } });
  filter.addEventListener('change', () => { currentPage = 1; void loadItems(); });
  await loadItems();
}

async function storyPage(id) {
  const story = await api(`/stories/${id}`);
  screen.replaceChildren(header(story.title, 'Edit the story, add scenes, choose a start, and publish when ready.'));
  const titleBar = el('div', { className: 'row spread' });
  titleBar.append(statusBadge(story.published), button('Delete story', async () => {
    if (!confirm(`Delete "${story.title}" and all its scenes?`)) return;
    await api(`/stories/${id}`, { method: 'DELETE' });
    navigate('#stories');
  }, 'btn danger'));
  screen.append(titleBar);

  const details = panel('Story settings');
  const form = el('form');
  const title = textInput(story.title);
  const summary = textInput(story.summary);
  const start = selectInput(story.scenes, story.startSceneId, 'No starting scene selected');
  const save = el('button', { text: 'Save story settings', className: 'btn primary' });
  save.type = 'submit';
  form.append(field('Title', title), field('Summary', summary), field('Start scene', start), save);
  form.addEventListener('submit', event => {
    event.preventDefault();
    void safely(async () => {
      save.disabled = true;
      try {
        await api(`/stories/${id}`, { method: 'PATCH', body: { title: title.value, summary: summary.value, startSceneId: start.value ? Number(start.value) : null } });
        flash('Story settings saved. Publishing is required after changes.');
        await storyPage(id);
      } finally { save.disabled = false; }
    });
  });
  details.append(form);

  const scenesPanel = panel('Scenes');
  const allScenes = el('div');
  for (const scene of story.scenes) {
    const row = el('div', { className: 'card' });
    const info = el('div', { className: 'card-content' });
    info.append(el('h3', { text: `${scene.title}${story.startSceneId === scene.id ? ' · Start' : ''}` }),
      el('p', { text: `${scene.isEnding ? 'Ending' : `${scene.choices.length} outgoing choices`} · Scene #${scene.id}`, className: 'muted' }));
    row.append(info, el('a', { href: `#scene/${scene.id}`, text: 'Edit scene', className: 'btn subtle' }));
    allScenes.append(row);
  }
  if (!story.scenes.length) allScenes.append(el('div', { text: 'No scenes yet. Add one below.', className: 'empty' }));
  const createScene = el('form');
  const sceneTitle = textInput('', 'e.g. The courtyard');
  sceneTitle.required = true;
  const sceneBody = el('textarea');
  sceneBody.placeholder = 'What happens in this scene?';
  const createBtn = el('button', { text: 'Add scene', className: 'btn primary' });
  createBtn.type = 'submit';
  createScene.append(field('Scene title', sceneTitle), field('Scene text', sceneBody), createBtn);
  createScene.addEventListener('submit', event => {
    event.preventDefault();
    void safely(async () => {
      createBtn.disabled = true;
      try {
        const scene = await api(`/stories/${id}/scenes`, { method: 'POST', body: { title: sceneTitle.value, body: sceneBody.value } });
        navigate(`#scene/${scene.id}`);
      } finally { createBtn.disabled = false; }
    });
  });
  scenesPanel.append(allScenes, createScene);

  const publishPanel = panel('Publish checks');
  publishPanel.append(el('p', { text: 'Publishing requires a start scene, no unreachable scenes, and no unmarked dead ends.', className: 'muted' }));
  const errors = el('div');
  publishPanel.append(button('Validate and publish', async () => {
    errors.replaceChildren();
    try {
      await api(`/stories/${id}/publish`, { method: 'POST' });
      flash('Story published successfully! You can now play it.');
      await storyPage(id);
    } catch (error) {
      if (error.details) {
        const box = el('div', { className: 'error-list' });
        box.append(el('strong', { text: 'Cannot publish: ' + error.message }));
        const items = el('ul');
        if (error.details.start) items.append(el('li', { text: error.details.start }));
        for (const scene of error.details.unreachable ?? []) items.append(el('li', { text: `Unreachable: ${scene.title} (#${scene.id})` }));
        for (const scene of error.details.deadEnds ?? []) items.append(el('li', { text: `Dead end: ${scene.title} (#${scene.id})` }));
        box.append(items);
        errors.append(box);
      } else flash(error.message, true);
    }
  }, 'btn primary'), errors);
  screen.append(details, scenesPanel, publishPanel);
}

async function scenePage(id) {
  const scene = await api(`/scenes/${id}`);
  const allScenes = await api(`/stories/${scene.storyId}/scenes`);
  screen.replaceChildren(header(scene.title, `Editing scene in ${scene.story.title}`, `#story/${scene.storyId}`));
  const edit = panel('Scene content');
  const form = el('form');
  const title = textInput(scene.title);
  const body = el('textarea');
  body.value = scene.body;
  const ending = el('input', { type: 'checkbox' });
  ending.checked = scene.isEnding;
  const save = el('button', { text: 'Save scene', className: 'btn primary' });
  save.type = 'submit';
  form.append(field('Title', title), field('Text', body), field('This is an ending', ending), save);
  form.addEventListener('submit', event => {
    event.preventDefault();
    void safely(async () => {
      await api(`/scenes/${id}`, { method: 'PATCH', body: { title: title.value, body: body.value, isEnding: ending.checked } });
      flash('Scene saved. The story is now a draft until republished.');
    });
  });
  edit.append(form);
  edit.append(button('Delete this scene', async () => {
    if (!confirm('Delete this scene? Choices targeting it must be removed first.')) return;
    await api(`/scenes/${id}`, { method: 'DELETE' });
    navigate(`#story/${scene.storyId}`);
  }, 'btn danger'));

  const choices = panel('Choices leaving this scene');
  choices.append(el('p', { text: 'Each choice is a directed arrow from this scene to a scene in the same story.', className: 'muted' }));
  if (!scene.choices.length) choices.append(el('div', { text: 'There are no choices yet. Mark this scene as an ending or add a choice.', className: 'empty' }));
  for (const choice of scene.choices) {
    const card = el('div', { className: 'card' });
    const text = textInput(choice.text);
    const target = selectInput(allScenes, choice.toSceneId);
    const actions = el('div', { className: 'actions' });
    actions.append(button('Save choice', async () => {
      await api(`/choices/${choice.id}`, { method: 'PATCH', body: { text: text.value, toSceneId: Number(target.value) } });
      flash('Choice updated.');
    }), button('Delete', async () => {
      await api(`/choices/${choice.id}`, { method: 'DELETE' });
      await scenePage(id);
    }, 'btn danger'));
    card.append(field('Choice text', text), field('Destination', target), actions);
    choices.append(card);
  }
  const add = el('form');
  const choiceText = textInput('', 'e.g. Open the door');
  const target = selectInput(allScenes, null);
  const addButton = el('button', { text: 'Add choice', className: 'btn primary' });
  addButton.type = 'submit';
  add.append(field('New choice text', choiceText), field('Destination scene', target), addButton);
  add.addEventListener('submit', event => {
    event.preventDefault();
    void safely(async () => {
      await api(`/scenes/${id}/choices`, { method: 'POST', body: { text: choiceText.value, toSceneId: Number(target.value) } });
      await scenePage(id);
    });
  });
  choices.append(add);
  screen.append(edit, choices);
}

async function playPage(id) {
  const play = await api(`/plays/${id}`);
  const scene = play.scene;
  screen.replaceChildren(header(play.story.title, `Scene ${scene.id} · Your progress is saved in the database.`));
  const panelNode = panel(scene.title);
  panelNode.append(el('p', { text: scene.body, className: 'story-body' }));
  if (scene.isEnding) panelNode.append(el('div', { text: 'THE END · You reached an ending.', className: 'ending' }));
  else if (!scene.choices.length) panelNode.append(el('p', { text: 'No choices available. This story may need editing.', className: 'error-list' }));
  for (const choice of scene.choices) {
    panelNode.append(button(choice.text + ' →', async btn => {
      btn.disabled = true;
      try {
        await api(`/plays/${id}/choices`, { method: 'POST', body: { choiceId: choice.id } });
        await playPage(id);
      } finally { btn.disabled = false; }
    }, 'btn choice-button'));
  }
  panelNode.append(el('a', { href: '#stories', text: '← Back to stories', className: 'breadcrumb' }));
  screen.append(panelNode);
}

async function route() {
  const hash = location.hash || '#stories';
  if (hash === '#stories') return page(storiesPage);
  const story = hash.match(/^#story\/(\d+)$/);
  if (story) return page(() => storyPage(Number(story[1])));
  const scene = hash.match(/^#scene\/(\d+)$/);
  if (scene) return page(() => scenePage(Number(scene[1])));
  const play = hash.match(/^#play\/(\d+)$/);
  if (play) return page(() => playPage(Number(play[1])));
  screen.replaceChildren(el('p', { text: 'Page not found.' }), el('a', { text: 'Back to stories', href: '#stories' }));
}
window.addEventListener('hashchange', () => { void route(); });
void route();
