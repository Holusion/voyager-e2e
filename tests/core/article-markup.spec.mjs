// What articles keep of their markup, through the article editor and in the reader.
// Embed codes, media and links must come out as they were written: the attributes a provider's embed code
// or an author relies on, and URLs relative to the article.
import { test, expect } from '../../src/fixtures.mjs';
import { cubeGLB, sceneDocument, toneWAV } from '../../src/assets.mjs';

// Story's panels need more room than Explorer alone.
test.use({ viewport: { width: 1280, height: 800 } });

const path = 'scene.svx.json';
const article = 'articles/article.html';

const youTube = '<iframe width="560" height="315" src="https://www.youtube.com/embed/M7lc1UVf-VE?si=e2e" '
  + 'title="YouTube video player" frameborder="0" '
  + 'allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" '
  + 'referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>';

const photo = '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="#f60"/></svg>';

/**
 * Markup an author may write or paste, one block per concern. Each element gets an id, see `withIds`,
 * so it can be found again however the editor rearranges the article.
 */
const catalog = [
  // embeds, with the attributes providers' embed codes carry
  `<p>${youTube}</p>`,
  '<p><iframe src="https://player.vimeo.com/video/76979871" width="640" height="360" name="player" loading="lazy" '
    + 'sandbox="allow-scripts allow-same-origin" allow="autoplay; fullscreen; picture-in-picture" style="border: 0px;" class="embed"></iframe></p>',
  // media, with their sources and captions
  '<p><video controls poster="photo.svg" preload="metadata" loop muted playsinline width="320" height="240" crossorigin="anonymous">'
    + '<source src="clip.webm" type="video/webm"><track kind="captions" src="clip.vtt" srclang="en" label="English" default></video></p>',
  '<p><audio controls src="narration.wav" preload="none" loop crossorigin="anonymous"></audio></p>',
  // images
  '<figure class="image"><img src="photo.svg" alt="An orange square" width="8" height="8" title="Square" loading="lazy" '
    + 'decoding="async" fetchpriority="low" referrerpolicy="no-referrer" srcset="photo.svg 1x, photo.svg 2x" sizes="8px">'
    + '<figcaption>Caption</figcaption></figure>',
  '<p><picture><source srcset="photo.svg" media="(min-width: 1px)" type="image/svg+xml" width="8" height="8">'
    + '<img src="photo.svg" alt="The same square"></picture></p>',
  // links: to a file beside the article, another site, a part of the article, an address
  '<p><a href="narration.wav" download="narration.wav" type="audio/wav">file</a> '
    + '<a href="https://www.si.edu/" target="_blank" rel="noopener" title="Smithsonian" hreflang="en" referrerpolicy="origin">site</a> '
    + '<a href="#notes">anchor</a> <a href="mailto:someone@example.com">address</a></p>',
  // text
  '<h2 id="notes">Notes</h2>',
  '<blockquote cite="https://example.com/source"><p lang="fr" dir="ltr">Citation <q cite="https://example.com/quote">courte</q></p></blockquote>',
  '<p><abbr title="Smithsonian Institution">SI</abbr> <time datetime="2024-01-02">2 January</time> <del datetime="2024-01-01">old</del> '
    + '<ins cite="https://example.com/why">new</ins> <span data-term="bone" aria-label="Bone">os</span> <mark>marked</mark> '
    + 'H<sub>2</sub>O x<sup>2</sup></p>',
  '<ol start="3" reversed type="a"><li value="5">item</li></ol>',
  '<table><caption>Data</caption><thead><tr><th scope="col" colspan="2">Head</th></tr></thead>'
    + '<tbody><tr><td rowspan="1">a</td><td>b</td></tr></tbody></table>',
  '<details open name="more"><summary>More</summary><p>Details</p></details>',
].join('');

/** Attributes whose value is a URL: relative ones are relative to the article. */
const urlAttributes = ['src', 'href', 'poster', 'cite'];

/**
 * Serve a scene with one article and the files it refers to.
 */
function articleScene(site, content) {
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
function withIds(page, html) {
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
function differences(page, expected, actual, base) {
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
async function openArticle(page, mountStory) {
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
async function saveArticle(site, toolbar) {
  const count = site.writes(article).length;
  await toolbar.getByRole('button', { name: 'Save' }).click();
  await expect.poll(() => site.writes(article).length).toBe(count + 1);
  return site.writes(article).at(-1).toString();
}

/** Open the article in Explorer's reader. Returns the reader's content. */
async function readArticle(mount) {
  const explorer = await mount({ document: path, prompt: 'false' });
  await explorer.waitForEvents('scene-load');
  await explorer.call('setActiveArticle', 'article');
  const container = explorer.locator('sv-reader-view .sv-container');
  await expect(container.locator('*').first()).toBeAttached();
  return container;
}

/** A TinyMCE dialog, by its title. */
const dialog = (page, title) => page.getByRole('dialog', { name: title });

test.describe('article markup', { tag: '@pending:fix-article-media' }, () => {
  test('keeps an article\'s markup through the editor', async ({ site, page, mountStory }) => {
    const content = await withIds(page, catalog);
    articleScene(site, content);
    const { toolbar } = await openArticle(page, mountStory);

    const saved = await saveArticle(site, toolbar);

    expect(await differences(page, content, saved)).toEqual([]);
  });

  test('shows an article\'s markup in the reader', async ({ site, page, mount }) => {
    const content = await withIds(page, catalog);
    articleScene(site, content);
    const reader = await readArticle(mount);

    const shown = await reader.evaluate(element => element.innerHTML);

    // Relative URLs resolve beside the article.
    expect(await differences(page, content, shown, new URL(article, site.base).href)).toEqual([]);
  });

  // The editor parses what it loads: what would run code goes, in any article it saves.
  test('drops scripts and event handlers', async ({ site, page, mountStory }) => {
    articleScene(site, '<p id="text" onclick="window.ran = true">Text <a id="link" href="javascript:window.ran = true">link</a></p>'
      + '<p><img id="image" src="missing.svg" onerror="window.ran = true" alt=""></p><script>window.ran = true</script>');
    const { toolbar } = await openArticle(page, mountStory);

    const saved = await saveArticle(site, toolbar);

    expect(saved).not.toMatch(/onclick|onerror|javascript:|<script/);
    expect(saved).toMatch(/<p id="text">Text/);
  });

  test('keeps a pasted YouTube embed code\'s attributes', async ({ site, page, mountStory, mount }) => {
    articleScene(site, '<p id="text">Text</p>');
    const { toolbar, content } = await openArticle(page, mountStory);
    await content.getByText('Text').click();
    await page.keyboard.press('End');

    await toolbar.getByRole('button', { name: 'Insert/edit media' }).click();
    const media = dialog(page, 'Insert/Edit Media');
    await media.getByRole('tab', { name: 'Embed' }).click();
    await media.getByRole('textbox').fill(youTube);
    await media.getByRole('button', { name: 'Save' }).click();
    await expect(media).toHaveCount(0);
    const saved = await saveArticle(site, toolbar);

    const embedded = {
      src: 'https://www.youtube.com/embed/M7lc1UVf-VE?si=e2e',
      title: 'YouTube video player',
      allow: 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share',
      referrerpolicy: 'strict-origin-when-cross-origin',
    };
    const iframe = await page.evaluate(html => {
      const template = document.createElement('template');
      template.innerHTML = html;
      const iframe = template.content.querySelector('iframe');
      return iframe && Object.fromEntries([...iframe.attributes].map(({ name, value }) => [name, value]));
    }, saved);
    expect(iframe).toMatchObject({ ...embedded, allowfullscreen: expect.anything() });

    // As the reader shows it: YouTube only plays with a referrer, whatever the page's own policy.
    const reader = await readArticle(mount);
    const shown = reader.locator('iframe');
    for (const [name, value] of Object.entries(embedded)) await expect(shown).toHaveAttribute(name, value);
    await expect(shown).toHaveAttribute('allowfullscreen');
  });

  test('links to a file beside the article', async ({ site, page, mountStory, mount }) => {
    articleScene(site, '<p id="text">Listen</p>');
    const { toolbar, content } = await openArticle(page, mountStory);
    await content.getByText('Listen').dblclick();

    await toolbar.getByRole('button', { name: 'Insert/edit link' }).click();
    const link = dialog(page, 'Insert/Edit Link');
    await link.getByRole('combobox', { name: 'URL' }).fill('narration.wav');
    await link.getByRole('button', { name: 'Save' }).click();
    // Without a protocol, the editor asks whether this is another site, rather than making it one: it is not.
    const ask = page.getByRole('dialog').filter({ hasText: 'external link' });
    // An assertion rather than the click's own wait: a build that doesn't ask then fails, not times out.
    await expect(ask).toBeVisible();
    await ask.getByRole('button', { name: 'No' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    expect(await saveArticle(site, toolbar)).toContain('href="narration.wav"');
    const reader = await readArticle(mount);
    await expect(reader.getByRole('link', { name: 'Listen' })).toHaveAttribute('href', new URL('articles/narration.wav', site.base).href);
  });

  test('plays audio given relative to the article', async ({ site, page, mountStory, mount }) => {
    articleScene(site, '<p id="text">Text</p>');
    const { toolbar, content } = await openArticle(page, mountStory);
    await content.getByText('Text').click();
    await page.keyboard.press('End');

    await toolbar.getByRole('button', { name: 'Insert/edit media' }).click();
    const media = dialog(page, 'Insert/Edit Media');
    await media.getByRole('combobox', { name: 'Source' }).fill('narration.wav');
    await media.getByRole('button', { name: 'Save' }).click();
    await expect(media).toHaveCount(0);

    // Inserted, the clip already plays in the editor: it is found, and lasts a second.
    const duration = audio => audio.evaluate(element => new Promise(resolve => {
      if (element.readyState >= 1) resolve(element.duration);
      element.addEventListener('loadedmetadata', () => resolve(element.duration), { once: true });
      element.addEventListener('error', () => resolve(NaN), { once: true });
      element.load();
    }));
    // Not the copy the editor keeps of what is selected, out of any paragraph.
    expect(await duration(content.locator('p audio'))).toBeCloseTo(1, 1);

    expect(await saveArticle(site, toolbar)).toContain('src="narration.wav"');
    const reader = await readArticle(mount);
    expect(await duration(reader.locator('audio'))).toBeCloseTo(1, 1);
  });

  // Articles saved by previous versions hold the editor's previews of their iframes: a wrapper
  // with the iframe's attributes, around a copy with only some of them.
  const preview = '<p id="text">Text <span class="mce-preview-object mce-object-iframe" contenteditable="false" data-mce-object="iframe" '
    + 'data-mce-p-allowfullscreen="allowfullscreen" data-mce-p-allow="autoplay; fullscreen" data-mce-p-frameborder="0" '
    + 'data-mce-p-src="https://player.vimeo.com/video/76979871" data-mce-p-title="Vimeo player">'
    + '<iframe src="https://player.vimeo.com/video/76979871" width="640" height="360" frameborder="0" allowfullscreen="allowfullscreen" '
    + 'data-mce-src="https://player.vimeo.com/video/76979871"></iframe><span class="mce-shim"></span></span></p>';

  test('shows an iframe saved as an editor preview as it was embedded', async ({ site, mount }) => {
    articleScene(site, preview);
    const reader = await readArticle(mount);

    const iframe = reader.locator('iframe');
    await expect(iframe).toHaveAttribute('allow', 'autoplay; fullscreen');
    await expect(iframe).toHaveAttribute('title', 'Vimeo player');
    await expect(reader.locator('.mce-preview-object, .mce-shim')).toHaveCount(0);
  });

  test('saves an iframe saved as an editor preview as it was embedded', async ({ site, page, mountStory }) => {
    articleScene(site, preview);
    const { toolbar } = await openArticle(page, mountStory);

    const saved = await saveArticle(site, toolbar);

    expect(saved).not.toContain('mce-');
    expect(saved).toMatch(/<iframe [^>]*allow="autoplay; fullscreen"/);
    expect(saved).toMatch(/<iframe [^>]*title="Vimeo player"/);
  });
});
