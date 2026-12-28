const en = {
  title: '(no name)',
  hint: 'Tap the map to leave a mark.',
  near: 'Zoom in to see the marks.',
  placed: 'Marked.',
  already: 'There is a mark here already.',
  off: 'Marks go on streets and paths, and in parks.',
  crowded: 'There are many marks around here already.',
  busy: 'That was a lot at once. Please wait a minute.',
  failed: 'That did not work. Please try later.',
  here: 'Where I am',
  lost: 'Could not find your location.',
  outside: 'You are outside this map.',
  leave: 'Leave a mark here',
  unsigned: 'No name is kept.',
  done: 'Already taken care of',
  fades: n => n === 1 ? 'Fades by itself within a day.' : `Fades by itself in ${n} days.`,
  gone: n => `Taken care of in the last 24 hours: ${n}`,
  closer: 'Zoom in',
  farther: 'Zoom out',
  ask: 'About this map',
  about: [
    'People leave a mark where they see litter, something dropped, and the like. Someone passing by takes care of it, if they feel like it.',
    'Whether you took care of it or found it done, tap the mark and choose “Already taken care of”. It goes away. A mark that bothers you can be removed the same way.',
    'This map does not record who placed a mark or who took care of it. A stranger may have placed it, so stay away from marks in the dark, or where no one else is around. Use this map at your own risk.'
  ],
  contact: 'Contact',
  close: 'Close',
  kinds: {
    trash: ['Litter', 'Leave needles and broken glass to the city.'],
    drain: ['Leaves on a drain', 'Only what you can reach without stepping into the road, and not during a storm.'],
    glove: ['Something dropped', 'For a glove or the like, putting it where it is easy to see is enough. Take a wallet or keys to the police.'],
    cart: ['A stray shopping cart', '']
  }
}
const ja = {
  title: '（名前なし）',
  hint: '地図を押すと、印を置けます。',
  near: '地図を拡大すると、印が見えます。',
  placed: '置きました。',
  already: 'もう印があります。',
  off: '印を置けるのは、道と公園です。',
  crowded: 'この辺りには、もうたくさんの印があります。',
  busy: '続けて押しすぎたようです。1分ほど待ってください。',
  failed: 'つながりませんでした。あとでもう一度お試しください。',
  here: '今いる場所',
  lost: '場所がわかりませんでした。',
  outside: '今いる場所は、この地図の外です。',
  leave: 'ここに印を置く',
  unsigned: '名前は残りません。',
  done: '片づいていた',
  fades: n => `あと${n}日で、自然に消えます。`,
  gone: n => `この24時間に片づいた印：${n}`,
  closer: '拡大',
  farther: '縮小',
  ask: 'この地図について',
  about: [
    'ゴミや落としものなどを見かけた人が印を置き、通りかかった人が、気が向いたら片づける地図です。',
    '片づけたときも、もう片づいていたときも、印を押して「片づいていた」を選ぶと消えます。置かれて困る印も、同じように消せます。',
    'だれが置いたか、だれが片づけたかは、記録していません。知らない人が置いた印なので、暗い時間帯や、人通りのない場所では、近づかないでください。ご利用は、ご自身の責任でお願いします。'
  ],
  contact: '連絡先',
  close: '閉じる',
  kinds: {
    trash: ['ゴミ', '針や割れたガラスには触らず、市の窓口へ。'],
    drain: ['排水口の落ち葉', '車道に出ずに届く範囲で。雨の最中はやめておきましょう。'],
    glove: ['落としもの', '手袋などは、見えやすい所に置いておくだけで大丈夫です。財布や鍵は、警察へ。'],
    cart: ['置きっぱなしのカート', '']
  }
}
// To add a language, write its words like the ones above and list it here
export const all = { en, ja }
export const language = Object.keys(all).find(l => navigator.language.startsWith(l)) || 'en'
export default all[language]
