const {chromium}=require(process.env.PACERMIND_PLAYWRIGHT_MODULE || 'playwright');
const assert=require('node:assert/strict');
const base=process.env.PACERMIND_PREVIEW_URL || 'http://127.0.0.1:4173/';
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.PACERMIND_CHROMIUM});
  try {
    const page=await browser.newPage({viewport:{width:390,height:844},locale:'en-US'});
    await page.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
    for(const lang of ['zh-Hans','zh-Hant','en','de','fr','ja','ko','pt-BR','es']){
      const expected=lang.split('-BR')[0];
      for(const name of ['terms','privacy']){
        await page.goto(base+name+'.html?lang='+lang);
        await page.evaluate(()=>window.PM_I18N.ready);
        assert.equal(await page.locator('html').getAttribute('lang'),expected);
        const text=await page.locator('main').innerText();
        assert.match(text,/2026-12-14/);
        assert.match(text,/rainlonely@me.com/);
        assert.doesNotMatch(text,/do not maintain user accounts|不维护用户账号/);
        if(name==='privacy'){
          assert.match(text,/DeepSeek/);
          assert.match(text,/30/);
          assert.ok((await page.locator('[data-terms-link]').getAttribute('href')).endsWith('lang='+expected));
        } else {
          assert.equal(await page.locator('article:visible').getAttribute('lang'),expected);
          assert.match(text,/100/);
        }
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,lang+' '+name);
        assert.equal(await page.evaluate(()=>localStorage.getItem('pacermind-locale-v1')),null);
      }
      console.log('PASS',lang);
    }
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
