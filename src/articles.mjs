// Articles in Story's editor and Explorer's reader, for the specs about their content.
import { expect } from './fixtures.mjs';
import { cubeGLB, sceneDocument, toneWAV } from './assets.mjs';

export const path = 'scene.svx.json';
export const article = 'articles/article.html';

const photo = '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="#f60"/></svg>';

/** Attributes whose value is a URL: relative ones are relative to the article. */
const urlAttributes = ['src', 'href', 'poster', 'cite'];

/**
 * Serve a scene with one article and the files it refers to.
 */
export function articleScene(site, content) {
  const document = sceneDocument({
    models: [{ derivatives: { High: 'cube.glb' } }],
    articles: [{ id: 'article', titles: { EN: 'The article' }, uris: { EN: article } }],
  });
  site.set(path, document).set('cube.glb', cubeGLB()).set(article, content)
    .set('articles/narration.wav', toneWAV({ seconds: 1 }))
    .set('articles/photo.svg', photo, 'image/svg+xml')
    .set('articles/clip.vtt', 'WEBVTT\n', 'text/vtt');
}

/** Give each element of `html` an id, unless it has one. */
export function withIds(page, html) {
  return page.evaluate(html => {
    const template = document.createElement('template');
    template.innerHTML = html;
    template.content.querySelectorAll('*').forEach((element, index) => { if (!element.id) element.id = `e${index}`; });
    return template.innerHTML;
  }, html);
}

/**
 * Differences between the elements of `expected` and those of `actual` with the same id:
 * elements gone, attributes lost, added or changed. Relative URLs in `expected` are resolved against
 * `base` when given, as the reader does. An empty list means the markup made it through.
 */
export function differences(page, expected, actual, base) {
  return page.evaluate(([expected, actual, base, urlAttributes]) => {
    const parse = html => {
      const template = document.createElement('template');
      template.innerHTML = html;
      return template.content;
    };
    const resolved = (name, value) => {
      if (!base || !urlAttributes.includes(name) || /^(?:[a-z][a-z\d+.-]*:|[/#?])/i.test(value)) return value;
      return new URL(value, base).href;
    };
    // Boolean attributes are on when present, whatever their value. Styles are compared as the browser reads them.
    const normalized = (element, name, value) => {
      if (name === 'style') {
        const probe = document.createElement('div');
        probe.setAttribute('style', value);
        return probe.style.cssText;
      }
      if (typeof element[name] === 'boolean' || ['allowfullscreen', 'playsinline', 'default', 'reversed', 'open'].includes(name)) return 'on';
      return value;
    };
    const after = parse(actual);
    const found = [];
    for (const element of parse(expected).querySelectorAll('[id]')) {
      const label = `<${element.localName} id="${element.id}">`;
      const other = after.getElementById(element.id);
      if (!other) {
        found.push(`${label} is gone`);
        continue;
      }
      if (other.localName !== element.localName) found.push(`${label} became <${other.localName}>`);
      for (const { name, value } of element.attributes) {
        if (!other.hasAttribute(name)) {
          found.push(`${label} lost ${name}="${value}"`);
          continue;
        }
        const want = normalized(element, name, resolved(name, value));
        const got = normalized(other, name, other.getAttribute(name));
        if (want !== got) found.push(`${label} ${name}: "${want}" became "${got}"`);
      }
      for (const { name, value } of other.attributes) {
        if (!element.hasAttribute(name)) found.push(`${label} gained ${name}="${value}"`);
      }
    }
    return found;
  }, [expected, actual, base, urlAttributes]);
}

/**
 * Open the article in Story's editor. Returns the editor's toolbar and content.
 */
export async function openArticle(page, mountStory) {
  const story = await mountStory({ document: path });
  await story.selectNode('VScene');
  await story.openTask('Articles');
  // Double-clicking an article edits it. Its row shows its title in the default and the active language.
  await story.locator('sv-article-list').getByText('The article').first().dblclick();
  const content = page.frameLocator('.tox-edit-area__iframe').locator('body');
  await expect(content.locator('*').first()).toBeAttached();
  return { toolbar: story.locator('.tox-tinymce .tox-toolbar__primary'), content };
}

/** Save the article from the editor's toolbar, and return what got written. */
export async function saveArticle(site, toolbar) {
  const count = site.writes(article).length;
  await toolbar.getByRole('button', { name: 'Save' }).click();
  await expect.poll(() => site.writes(article).length).toBe(count + 1);
  return site.writes(article).at(-1).toString();
}

/** Open the article in Explorer's reader. Returns the reader's content. */
export async function readArticle(mount) {
  const explorer = await mount({ document: path, prompt: 'false' });
  await explorer.waitForEvents('scene-load');
  await explorer.call('setActiveArticle', 'article');
  const container = explorer.locator('sv-reader-view .sv-container');
  await expect(container.locator('*').first()).toBeAttached();
  return container;
}

/** A TinyMCE dialog, by its title. */
export const dialog = (page, title) => page.getByRole('dialog', { name: title });
