// What articles keep of their markup, through the article editor and in the reader.
// Embed codes, media and links must come out as they were written: the attributes a provider's embed code
// or an author relies on, and URLs relative to the article.
import { test, expect } from '../../src/fixtures.mjs';
import { article, articleScene, dialog, differences, openArticle, readArticle, saveArticle, withIds } from '../../src/articles.mjs';

// Story's panels need more room than Explorer alone.
test.use({ viewport: { width: 1280, height: 800 } });

const youTube = '<iframe width="560" height="315" src="https://www.youtube.com/embed/M7lc1UVf-VE?si=e2e" '
  + 'title="YouTube video player" frameborder="0" '
  + 'allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" '
  + 'referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>';

/** Text with characters an article may be written with, beyond ASCII. */
const accented = 'Éléphant à côté — « guillemets », 50 °C, ½ œuf, ﬁn';

/**
 * Markup an author may write or paste, one block per concern. Each element gets an id, see `withIds`,
 * so it can be found again however the editor rearranges the article.
 */
const catalog = [
  // a style sheet of the article's own
  '<style>.lead { font-weight: bold; }</style>',
  // embeds, with the attributes providers' embed codes carry
  `<p>${youTube}</p>`,
  '<p><iframe src="https://player.vimeo.com/video/76979871" width="640" height="360" name="player" loading="lazy" '
    + 'sandbox="allow-scripts allow-same-origin" allow="autoplay; fullscreen; picture-in-picture" style="border: 0px;" class="embed"></iframe></p>',
  // media, with their sources and captions
  '<p><video controls poster="photo.svg" preload="metadata" loop muted playsinline width="320" height="240" crossorigin="anonymous">'
    + '<source src="clip.webm" type="video/webm"><track kind="captions" src="clip.vtt" srclang="en" label="English" default></video></p>',
  '<p><audio controls src="narration.wav" preload="none" loop crossorigin="anonymous"></audio></p>',
  // sized by the page, not by the article
  '<p><video controls src="clip.webm"></video></p>',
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
  `<p class="lead">${accented}</p>`,
  '<blockquote cite="https://example.com/source"><p lang="fr" dir="ltr">Citation <q cite="https://example.com/quote">courte</q></p></blockquote>',
  '<p><abbr title="Smithsonian Institution">SI</abbr> <time datetime="2024-01-02">2 January</time> <del datetime="2024-01-01">old</del> '
    + '<ins cite="https://example.com/why">new</ins> <span data-term="bone" aria-label="Bone">os</span> <mark>marked</mark> '
    + 'H<sub>2</sub>O x<sup>2</sup></p>',
  '<ol start="3" reversed type="a"><li value="5">item</li></ol>',
  '<table><caption>Data</caption><thead><tr><th scope="col" colspan="2">Head</th></tr></thead>'
    + '<tbody><tr><td rowspan="1">a</td><td>b</td></tr></tbody></table>',
  '<details open name="more"><summary>More</summary><p>Details</p></details>',
].join('');


test.describe('article markup', { tag: '@pending:fix-article-media' }, () => {
  test('keeps an article\'s markup through the editor', async ({ site, page, mountStory }) => {
    const content = await withIds(page, catalog);
    articleScene(site, content);
    const { toolbar } = await openArticle(page, mountStory);

    const saved = await saveArticle(site, toolbar);

    expect.soft(await differences(page, content, saved)).toEqual([]);
    // Saved as written, not as character references ("&eacute;").
    expect(saved).toContain(accented);
  });

  test('shows an article\'s markup in the reader', async ({ site, page, mount }) => {
    const content = await withIds(page, catalog);
    articleScene(site, content);
    const reader = await readArticle(mount);

    const shown = await reader.evaluate(element => element.innerHTML);

    // Relative URLs resolve beside the article.
    expect(await differences(page, content, shown, new URL(article, site.base).href)).toEqual([]);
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
