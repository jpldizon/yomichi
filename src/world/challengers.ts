// The people who play Warlords, by town: which shop they're in, how they play and what they say. Every town gets its
// own four (easy → hard); playing styles are defined in minigames/warlordsSim.ts. Japanese checked by the language reviewer.
import type { Level, StyleId } from '../minigames/warlordsSim';

export interface Line { ja: string; en: string }
export interface Challenger {
  id: string; name: string; ja: string; shop: string; level: Level; tag: string; style: StyleId;
  art: string;                   // art/npc set
  portrait?: string;             // picture on the Warlords screens (default: the art/npc one)
  owner?: boolean;               // stands where the staff do, behind the counter
  plays: string;                 // what to expect, in a sentence
  greet: Line; loses: Line; wins: Line;
}
export const CHALLENGERS: Record<string, Challenger[]> = {
  dotonbori: [
    { id: 'dotonbori-student', name: 'Student', ja: '学生{がくせい}', shop: 'うどん 道頓', level: 'easy', tag: 'Easy', style: 'reckless', art: 'young-local', portrait: 'art/shops/udon-student2.webp',
      plays: 'Charges in without looking and leaves pieces undefended.',
      greet: { ja: 'お、対戦{たいせん}する？やろうやろう！', en: 'Oh, want to play? Let’s do it!' }, loses: { ja: 'うわ、負{ま}けた！もう一回{いっかい}！', en: 'Aw, I lost! One more!' }, wins: { ja: 'やった、勝{か}った！', en: 'Yes! I won!' } },
    { id: 'dotonbori-office', name: 'Office worker', ja: '会社員{かいしゃいん}', shop: '定食 ひなた', level: 'medium', tag: 'Medium', style: 'careful', art: 'office-worker', portrait: 'art/shops/teishoku-office.webp',
      plays: 'Careful. Collects towns and never risks a piece without a reason.',
      greet: { ja: '昼休{ひるやす}みに一局{いっきょく}、いかがですか？', en: 'How about a game over lunch break?' }, loses: { ja: '参{まい}りました。お強{つよ}いですね。', en: 'I resign. You’re very good.' }, wins: { ja: 'やっぱり、堅実{けんじつ}が一番{いちばん}ですね。', en: 'Slow and steady really is best.' } },
    { id: 'dotonbori-regular', name: 'Regular', ja: '常連{じょうれん}さん', shop: '串カツ 天馬', level: 'medhard', tag: 'Medium-hard', style: 'brawler', art: 'older-local', portrait: 'art/shops/kushi-regular.webp',
      plays: 'Loves a fight. Goes after whoever is winning and throws captured pieces straight back in.',
      greet: { ja: 'おっ、やるか？手加減{てかげん}せえへんで。', en: 'Oh, you playing? I won’t go easy on you.' }, loses: { ja: '負{ま}けたわ！あんた、やるなあ。', en: 'You got me! You’re pretty good.' }, wins: { ja: 'まだまだやな。また来{こ}いや！', en: 'You’ve got a ways to go. Come back again!' } },
    { id: 'dotonbori-ramen', name: 'Ramen master', ja: '店主{てんしゅ}', shop: 'ラーメン 浪花屋', level: 'hard', tag: 'Hard', style: 'hunter', art: 'restaurant-owner', owner: true,
      plays: 'Patient. Plans ahead and works his way toward your general.',
      greet: { ja: '食{た}べ終{お}わったか。なら、一局{いっきょく}指{さ}そう。', en: 'Finished eating? Then let’s play a game.' }, loses: { ja: '……見事{みごと}だ。', en: '…Impressive.' }, wins: { ja: '焦{あせ}ったな。スープも勝負{しょうぶ}も、待{ま}つのが肝心{かんじん}だ。', en: 'You rushed. In soup and in a match, patience is what matters.' } },
  ],
  shinsekai: [
    { id: 'shinsekai-student', name: 'College student', ja: '大学生{だいがくせい}', shop: 'ゲームセンター 銀河', level: 'easy', tag: 'Easy', style: 'collector', art: '', portrait: 'art/shops/arcade-hoodie.webp',
      plays: 'Races to grab towns and almost never attacks, so nobody is watching over the pieces.',
      greet: { ja: '町{まち}集{あつ}めるの、めっちゃ楽{たの}しいねん。一回{いっかい}やってみいひん？', en: 'Collecting towns is so much fun. Want to give it a try?' }, loses: { ja: 'え、もう終{お}わり？町{まち}しか見{み}てへんかったわ！', en: 'Huh, it’s over already? I was only looking at the towns!' }, wins: { ja: 'うそ、勝{か}ってもうた！今日{きょう}、ついてるわ！', en: 'No way, I won! It’s my lucky day!' } },
    { id: 'shinsekai-novelist', name: 'Novelist', ja: '小説家{しょうせつか}', shop: '純喫茶 すみれ', level: 'medium', tag: 'Medium', style: 'schemer', art: '', portrait: 'art/shops/coffee-novelist.webp',
      plays: 'Keeps out of fights and loves dropping captured pieces back in where you least want them.',
      greet: { ja: 'ちょうど、筆{ふで}が止{と}まったところです。一局{いっきょく}、お付{つ}き合{あ}いください。', en: 'I’ve just run out of words. Please keep me company for a game.' }, loses: { ja: 'この結末{けつまつ}は、私{わたし}には書{か}けませんでした。', en: 'I could never have written this ending.' }, wins: { ja: '最後{さいご}のどんでん返{がえ}し、いかがでしたか？', en: 'So, how did you like the twist at the end?' } },
    { id: 'shinsekai-porter', name: 'Market porter', ja: '市場{いちば}の兄{にい}さん', shop: '立ち飲み 千成', level: 'medhard', tag: 'Medium-hard', style: 'rival', art: '', portrait: 'art/shops/standing-porter.webp',
      plays: 'Comes straight for you: your pieces and your land first, whoever is winning.',
      greet: { ja: '今日{きょう}の荷物{にもつ}は全部{ぜんぶ}運{はこ}んだ。次{つぎ}は、あんたの陣地{じんち}をもらうで。', en: 'I’ve hauled everything for today. Next I’m taking your land.' }, loses: { ja: '参{まい}った！荷物{にもつ}より重{おも}い一手{いって}やったわ。', en: 'I give up! That move was heavier than any load I carry.' }, wins: { ja: '朝{あさ}の早{はや}い男{おとこ}は、攻{せ}めるんも早{はや}いんや！', en: 'A man who’s up early is early to attack, too!' } },
    { id: 'shinsekai-master', name: 'Shogi master', ja: '将棋{しょうぎ}の先生{せんせい}', shop: '将棋クラブ 王手', level: 'hard', tag: 'Hard', style: 'counter', art: '', portrait: 'art/shops/shogi-master.webp',
      plays: 'Almost never leaves a piece undefended, and punishes you when you do.',
      greet: { ja: 'ゆっくりでええ。隙{すき}ができるまで、わしは何時間{なんじかん}でも待{ま}つで。', en: 'Take your time. I’ll wait for hours until you leave an opening.' }, loses: { ja: 'ほう……。長生{ながい}きはするもんやなあ。', en: 'Well, well... It pays to live a long life.' }, wins: { ja: '悔{くや}しいか？その気持{きも}ちが、あんたを強{つよ}うするんや。', en: 'Frustrating, isn’t it? That feeling is what will make you strong.' } },
  ],
  nakasu: [
    { id: 'nakasu-courier', name: 'Scooter courier', ja: '配達員{はいたついん}', shop: '博多ラーメン あかり', level: 'easy', tag: 'Easy', style: 'reckless', art: '', portrait: 'art/shops/hakata-courier2.webp',
      plays: 'Rushes in by the shortest route and leaves pieces undefended.',
      greet: { ja: '配達{はいたつ}の合間{あいま}に一局{いっきょく}、どう？すぐ終{お}わるけん！', en: 'How about a game between deliveries? It won’t take long!' }, loses: { ja: 'うわ、飛{と}ばしすぎた！もう一回{いっかい}！', en: 'Whoa, I went too fast! One more!' }, wins: { ja: 'よっしゃ！最短{さいたん}ルートで勝{か}ったばい！', en: 'Yes! I won by the shortest route!' } },
    { id: 'nakasu-collector', name: 'Antique collector', ja: '骨董{こっとう}の収集家{しゅうしゅうか}', shop: '博多人形 いずみ工房', level: 'medium', tag: 'Medium', style: 'careful', art: '', portrait: 'art/shops/dolls-collector.webp',
      plays: 'Treats every piece like a treasure: takes towns quietly and never risks one without a reason.',
      greet: { ja: '一局{いっきょく}、お手合{てあ}わせ願{ねが}えますかな。', en: 'Might I ask you for a game?' }, loses: { ja: 'これは、お見事{みごと}。良{よ}いものを見{み}せていただきました。', en: 'Splendidly done. You have shown me something fine.' }, wins: { ja: '失礼{しつれい}ながら、目利{めき}きには少々{しょうしょう}自信{じしん}がございましてな。', en: 'If I may say so, I do have some confidence in my eye.' } },
    { id: 'nakasu-auctioneer', name: 'Auction woman', ja: '競{せ}り人{にん}', shop: '港食堂 はまきち', level: 'medhard', tag: 'Medium-hard', style: 'brawler', art: '', portrait: 'art/shops/market-seri.webp',
      plays: 'Outbids everyone: goes after whoever is winning and throws captured pieces straight back in.',
      greet: { ja: 'さあ、いくらから始{はじ}める？あんたの駒{こま}、全部{ぜんぶ}競{せ}り落{お}とすばい！', en: 'So, where shall we start the bidding? I’ll win every one of your pieces!' }, loses: { ja: '参{まい}った！高{たか}い買{か}い物{もの}になったねえ！', en: 'You got me! That turned out to be an expensive purchase!' }, wins: { ja: 'はい、落札{らくさつ}！この町{まち}、もろうたばい！', en: 'Sold! This town is mine!' } },
    { id: 'nakasu-hostess', name: 'Retired hostess', ja: '元{もと}ホステスさん', shop: '屋台 ちよ', level: 'hard', tag: 'Hard', style: 'hunter', art: '', portrait: 'art/shops/yatai-mama.webp',
      plays: 'Smiles, gives nothing away, and quietly closes in on your general.',
      greet: { ja: 'ゆっくりなさいな。夜{よる}は長{なが}いのよ。', en: 'Take your time. The night is long.' }, loses: { ja: 'まあ……。久{ひさ}しぶりに、どきどきしたわ。', en: 'My... My heart hasn’t raced like that in a long time.' }, wins: { ja: 'ふふ。相手{あいて}が笑{わら}っているときほど、気{き}をつけなきゃだめよ。', en: 'Heh. The more your opponent smiles, the more careful you need to be.' } },
  ],
};
export const portraitOf = (c: Challenger) => c.portrait ?? `art/npc/${c.art}-se-idle.webp`;
export const challengerIn = (town: string, shop: string) => CHALLENGERS[town]?.find(c => c.shop === shop);

const KEY = 'yomichi.warlordsWins';
export function wins(): Record<string, number> { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, number>; } catch { return {}; } }
export function addWin(id: string) { const w = wins(); w[id] = (w[id] ?? 0) + 1; try { localStorage.setItem(KEY, JSON.stringify(w)); } catch { /* private mode */ } }
