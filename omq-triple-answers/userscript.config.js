export default {
  entry: './src/main.js',
  output: './dist/omq-triple-answers.user.js',
  debugOutput: './dist/omq-triple-answers.debug.user.js',
  meta: {
    name: 'OMQ Triple Answers',
    version: '1.0.0',
    description: 'Add synchronized artist, title, and mapper answers to OMQ.',
    match: ['https://osumusicquiz.com/*'],
    grant: ['GM_addStyle', 'GM_getValue', 'GM_setValue', 'unsafeWindow'],
    runAt: 'document-idle'
  }
};
