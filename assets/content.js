/* ============================================================
   Senior Year Survey — content
   ------------------------------------------------------------
   Everything the student reads lives in this file. Edit freely;
   the app (app.js) only knows about the *shapes* below, not the
   wording.

   INLINE MARKUP available in any prompt/help/html string:
     [[word]]            → glossed word (definition from GLOSSARY)
     [[key|shown text]]  → glossed, but display different text
     **bold**  *italic*
     Line breaks: use \n\n between paragraphs in `html` blocks.

   ITEM TYPES:
     prose    { html }
     text     { prompt, help, rows, placeholder }
     lines    { prompt, help, count, placeholders[] }
     single   { prompt, help, options[{v,label,note}] }
     multi    { prompt, help, options[], max }
     grid     { prompt, help, scale[{v,label}], rows[{v,label}] }
     rank     { prompt, help, options[{v,title,note}], pick }
     sliders  { prompt, help, rows[{v,label}], total }
     passage  { html }
     speak    { prompt, help, seconds, required, prep{label,placeholder} }
   ============================================================ */

/* Show the Chinese gloss under the English definition?
   ------------------------------------------------------------
   Every glossary entry carries a `zh` translation. Showing it lowers the
   cost of looking a word up, which matters for a student who might
   otherwise skip the glosses entirely; hiding it keeps the whole survey
   in English, which is the stronger position for a student who no longer
   needs the support. That is a teaching judgement, not a technical one.

   This sets the starting position only. The vocabulary panel (the A-Z
   button) has a "Show Chinese" checkbox that overrides it and remembers
   the choice, and the exported study list follows whatever is set. */

const SHOW_L1_DEFAULT = true;

const GLOSSARY = {
  "unrehearsed":   { pos: "adj", def: "not planned or practiced beforehand", zh: "未经准备的" },
  "filler":        { pos: "n",   def: "a sound or word — um, like, you know — that fills a pause while you think", zh: "填充词" },
  "register":      { pos: "n",   def: "how formal or casual language is; the “level” you speak at", zh: "语域 / 语体" },
  "hedge":         { pos: "v",   def: "to soften a statement so it sounds less certain or less forceful", zh: "委婉表达" },
  "blunt":         { pos: "adj", def: "so direct that it can sound rude", zh: "直率（可能显得生硬）" },
  "deflect":       { pos: "v",   def: "to turn attention away from yourself", zh: "回避、转移话题" },
  "concision":     { pos: "n",   def: "saying something in as few words as it needs", zh: "简洁" },
  "idiom":         { pos: "n",   def: "a phrase whose meaning you can’t work out from the separate words", zh: "习语" },
  "prosody":       { pos: "n",   def: "the rhythm, stress, and melody of speech — the music under the words", zh: "韵律" },
  "articulate":    { pos: "v",   def: "to put something into clear, organized words", zh: "清楚地表达" },
  "get by":        { pos: "phr v", def: "to manage — but only just", zh: "勉强应付" },
  "settle on":     { pos: "phr v", def: "to finally decide on one option", zh: "最终决定" },
  "live option":   { pos: "phr", def: "a possibility that is still genuinely open", zh: "仍然可行的选项" },
  "off limits":    { pos: "phr", def: "not to be entered or discussed", zh: "禁区、不谈的话题" },
  "self-promotion":{ pos: "n",   def: "talking about your own strengths and achievements", zh: "自我推销" },
  "rephrase":      { pos: "v",   def: "to say the same thing in different words", zh: "换个说法" },
  "sentence starter": { pos: "n", def: "the first few words of a sentence, given to you so you can begin", zh: "句子开头提示" },
  "dread":         { pos: "v",   def: "to fear something that is coming", zh: "害怕、发怵" },
  "costs me":      { pos: "phr", def: "takes a lot of effort or energy from me", zh: "很费劲" },
  "come across":   { pos: "phr v", def: "to give people a particular impression of yourself", zh: "给人的印象" },
  "talk around":   { pos: "phr v", def: "to describe a word you can’t remember instead of saying it", zh: "迂回表达" },
  "repair":        { pos: "n",   def: "in conversation: the fixing of a misunderstanding or a slip", zh: "会话修复" },
  "thought group": { pos: "n",   def: "a short chunk of words said together in one breath, with a small pause after", zh: "意群" },
  "stress":        { pos: "n",   def: "the syllable or word you say longer, louder, and higher", zh: "重音" },
  "overlap":       { pos: "v",   def: "to start speaking before the other person has finished", zh: "话轮重叠" },
  "seminar":       { pos: "n",   def: "a small class where students discuss rather than listen", zh: "研讨课" },
  "office hours":  { pos: "n",   def: "set times when a professor is in their office for students to drop in", zh: "答疑时间" },
  "take stock":    { pos: "idiom", def: "to stop and assess where you are", zh: "盘点、审视现状" },
  "tolerance":     { pos: "n",   def: "how much of something you can comfortably accept", zh: "容忍度" },
  "polish":        { pos: "n",   def: "the final layer of smoothness on something already competent", zh: "润色" },
  "freeze":        { pos: "v",   def: "to suddenly become unable to speak or move", zh: "卡壳、僵住" },
  "wing it":       { pos: "idiom", def: "to do something with no preparation", zh: "即兴发挥" },
  "small talk":    { pos: "n",   def: "light, low-stakes conversation with people you don’t know well", zh: "闲聊、寒暄" },
  "pin down":      { pos: "phr v", def: "to define something exactly", zh: "确定、说清楚" },
  "worth it":      { pos: "phr", def: "good enough to justify the effort it took", zh: "值得" },
  "niche":         { pos: "n",   def: "a small, specialized corner of a subject", zh: "小众领域" },
  "authority":     { pos: "n",   def: "the person in the room who knows the most about it", zh: "权威" },
  "awkward":       { pos: "adj", def: "uncomfortable, socially uneasy", zh: "尴尬" },
  "on the spot":   { pos: "phr", def: "right now, with no time to prepare", zh: "当场" },
  "trail off":     { pos: "phr v", def: "to let a sentence fade out without finishing it", zh: "话说一半没说完" },
  "hold your own": { pos: "idiom", def: "to perform as well as the others around you", zh: "不落下风" },
  "low-stakes":    { pos: "adj", def: "with little to lose if it goes badly", zh: "风险低的" },
  "nuance":        { pos: "n",   def: "a small difference in meaning or feeling", zh: "细微差别" },
  "run of speech": { pos: "n",   def: "how many words you get out before you stop or restart", zh: "连续说话的长度" },
  "cushion":       { pos: "n",   def: "a soft phrase placed before hard news to make it land gently", zh: "缓冲语" }
};

/* ------------------------------------------------------------
   Shared answer scales
   ------------------------------------------------------------ */

const COMFORT_SCALE = [
  { v: "comfortable", label: "I’m comfortable" },
  { v: "manage",      label: "I manage" },
  { v: "costs",       label: "I get by, but it costs me" },
  { v: "struggle",    label: "I struggle" },
  { v: "avoid",       label: "I avoid it" }
];

const AGREE_SCALE = [
  { v: "very",     label: "Very true of me" },
  { v: "somewhat", label: "Somewhat true" },
  { v: "rarely",   label: "Rarely true" },
  { v: "not",      label: "Not true at all" }
];

/* ------------------------------------------------------------
   Sections
   ------------------------------------------------------------ */

const SECTIONS = [

/* ========== 0. WELCOME ========== */
{
  id: "welcome",
  short: "Start here",
  eyebrow: "Year four",
  title: "Senior year — what do you want out of it?",
  lede: "Twenty minutes. Some questions you type, some you say out loud. There are no right answers, and nobody sees this but the two of us.",
  items: [
    { type: "prose", html:
      "Three things before you start.\n\n" +
      "**This survey is also a lesson.** It’s written at the level you’ll meet in a college [[seminar]] or an interview, not at the level of a textbook. Words with a dotted underline are glossed — tap or hover to see the meaning, in English first, Chinese underneath. At the end you can export every word you looked at as a study list.\n\n" +
      "**Some questions ask you to speak.** You’ll record short answers into this page. That is deliberate: your writing is already strong, so writing-only answers would tell us nothing we don’t know. The recordings are a baseline. In June we’ll play them back next to new ones and you’ll hear the distance you covered — that’s the point of taking them now, while they’re still [[unrehearsed]].\n\n" +
      "**You can be honest about not wanting things.** “I’d rather not” and “I don’t care about this” are useful answers. A year built on what you said you *should* want is a wasted year." },
    { type: "prose", html:
      "One practical note: everything you enter is saved in this browser as you go, so a refresh won’t lose your work. Nothing is uploaded anywhere." }
  ],
  tutor: {
    measuring: "Nothing yet — this is framing.",
    listenFor: [
      "Whether he reads the intro or skips it. If he skips, the glossing feature won’t get used; point it out once."
    ],
    probes: [
      "Before we start: what did you *think* this was going to be about?"
    ]
  }
},

/* ========== 1. BASELINE ========== */
{
  id: "baseline",
  short: "Baseline recording",
  eyebrow: "Section 1",
  title: "One minute, cold",
  lede: "Before you read anything else or think about English, we take a sample.",
  items: [
    { type: "prose", html:
      "Press record and talk for about a minute about your summer. Don’t plan it. Don’t write notes first. If you pause, [[filler|say “um”]], lose the thread or start the sentence again — leave it in. A clean, prepared answer is worth nothing to me here; I want to hear what happens when you [[wing it]]." },
    { type: "speak", id: "b_summer", seconds: 60, required: true,
      prompt: "Say your name, then talk about your summer for one minute.",
      help: "Cold, [[unrehearsed]], no notes. Stop when you run out — even if that’s at forty seconds." },
    { type: "single", id: "b_feel",
      prompt: "How was that?",
      options: [
        { v: "fine",     label: "Fine. Not a problem." },
        { v: "ok",       label: "A bit [[awkward|awkward]], but okay." },
        { v: "hard",     label: "Harder than it should have been." },
        { v: "bad",      label: "I hated it." },
        { v: "froze",    label: "I [[freeze|froze]] and had to restart." }
      ] },
    { type: "text", id: "b_why", rows: 3,
      prompt: "What was going on in your head while you were talking?",
      help: "Write it. This is the part you’re good at — use it.",
      placeholder: "e.g. “I was translating in my head and it was too slow…”" }
  ],
  tutor: {
    measuring: "Unrehearsed fluency baseline. Keep this file — it’s the before picture.",
    listenFor: [
      "Mean length of run: how many words between stops?",
      "Filler type — silent pauses, English fillers (um/like), or Mandarin fillers (那个 / 就是)? Mandarin fillers mean he’s still routing through L1.",
      "Self-repairs: does he restart sentences to fix grammar he could have let go?",
      "Does he stop at 20 seconds because he ran out of language, or ran out of interest?"
    ],
    probes: [
      "Which was harder — finding the words, or deciding what was worth saying?",
      "If you’d had two minutes to plan, what would you have said differently?"
    ]
  }
},

/* ========== 2. THREE YEARS IN ========== */
{
  id: "stock",
  short: "Three years in",
  eyebrow: "Section 2",
  title: "Taking stock",
  lede: "We’ve worked together for three years. Before we plan a fourth, let’s be accurate about where you actually are.",
  items: [
    { type: "text", id: "s_won", rows: 3,
      prompt: "Name one thing in English that used to be hard and now isn’t.",
      help: "Be specific. “Grammar” is not an answer; “I stopped worrying about articles” is.",
      placeholder: "" },
    { type: "text", id: "s_stuck", rows: 3,
      prompt: "Name one thing that was hard three years ago and is still hard.",
      help: "Same rule. Specific.",
      placeholder: "" },
    { type: "grid", id: "s_grid",
      prompt: "How does each of these actually feel now?",
      help: "Read the options carefully — they aren’t a 1-to-5 scale. “I manage” and “I [[get by]], but it [[costs me]]” are different claims, and the difference matters. Choosing the exact one is part of the exercise.",
      scale: COMFORT_SCALE,
      rows: [
        { v: "read_ac",   label: "Reading academic texts" },
        { v: "write_es",  label: "Writing essays" },
        { v: "spell",     label: "Spelling and mechanics" },
        { v: "listen_f",  label: "Listening to fast speech" },
        { v: "listen_a",  label: "Listening to unfamiliar accents" },
        { v: "sp_me",     label: "Speaking to me" },
        { v: "sp_known",  label: "Speaking to someone you know a little" },
        { v: "sp_new",    label: "Speaking to a stranger" },
        { v: "sp_group",  label: "Speaking in a group of three or more" },
        { v: "sp_video",  label: "Speaking on a video call" },
        { v: "sp_phone",  label: "Speaking on the phone, no video" },
        { v: "sp_present",label: "Presenting to a room" }
      ] },
    { type: "single", id: "s_gap",
      prompt: "Look down that column. Where’s the biggest gap between the reading/writing rows and the speaking rows?",
      help: "Most students find one. Some don’t.",
      options: [
        { v: "huge",   label: "Huge. My written English and my spoken English are barely the same language." },
        { v: "clear",  label: "Clear, but not shocking." },
        { v: "some",   label: "Some gap. It depends on the day." },
        { v: "none",   label: "No real gap — they’re about level." },
        { v: "other",  label: "The gap isn’t writing vs speaking. It’s something else." }
      ] },
    { type: "text", id: "s_other_gap", rows: 2, optional: true,
      prompt: "If you chose the last one — what is the real split?",
      help: "Skip if it doesn’t apply.",
      placeholder: "" }
  ],
  tutor: {
    measuring: "Self-knowledge accuracy, and the size of the receptive/productive gap in his own account of it.",
    listenFor: [
      "Compare his self-ratings against your own — where he under-rates himself is where confidence, not competence, is the problem.",
      "‘Speaking to me’ vs ‘speaking to a stranger’: if that gap is wide, the issue is audience anxiety, not language.",
      "Phone vs video vs in-person spread tells you how much he leans on visual cues."
    ],
    probes: [
      "You rated phone worse than video. What does the video give you?",
      "Which row would change your life most if it moved one step left?"
    ]
  }
},

/* ========== 3. UNPACKING SPEAKING ========== */
{
  id: "unpack",
  short: "The hard part",
  eyebrow: "Section 3",
  title: "What actually happens when speaking is hard",
  lede: "“Speaking is hard” is not a diagnosis. There are at least ten different problems hiding inside that sentence, and they need completely different practice.",
  items: [
    { type: "prose", html:
      "Read all of these before you choose. Some will sound almost the same — the [[nuance]] between them is exactly what I need." },
    { type: "multi", id: "u_causes", max: 5,
      prompt: "Which of these are true for you? Choose up to five.",
      help: "Choose the ones that are *actually* true, not the ones that sound like the right thing to say.",
      options: [
        { v: "retrieval", label: "I know the word — it just doesn’t arrive fast enough.",
          note: "The word is in there. The delay is the problem." },
        { v: "vocab",     label: "I often don’t know the word at all.",
          note: "A different problem: a gap, not a delay." },
        { v: "translate", label: "I know what I’d say in Chinese, and translating it slows me down." },
        { v: "pron",      label: "I’m not confident my pronunciation will be understood." },
        { v: "grammar",   label: "I’m afraid of making a grammar mistake out loud." },
        { v: "expected",  label: "I don’t know what people expect me to say in that situation.",
          note: "Not language — social script." },
        { v: "nothing",   label: "I often don’t have anything I want to say about the topic." },
        { v: "prefer",    label: "I’d simply rather listen than talk.",
          note: "A preference, not a deficit." },
        { v: "tiring",    label: "Talking to people is tiring for me — in Chinese too.",
          note: "Then it isn’t an English problem at all, and I should plan around it." },
        { v: "speed",     label: "The conversation moves on before I’ve finished building my sentence." },
        { v: "judge",     label: "I think about how I’m going to [[come across]], and that gets in the way." },
        { v: "trail",     label: "I start fine, then [[trail off]] because I can’t see the end of the sentence." }
      ] },
    { type: "prose", html:
      "**A note, since it matters.** “I’d rather listen” and “talking is tiring” are legitimate answers and I won’t treat them as faults to be cured. Plenty of excellent speakers of English are quiet people. What we’d build in that case is different: not more talk, but talk that’s worth the energy it costs you — shorter, denser, better aimed. Say so if that’s the honest answer." },
    { type: "rank", id: "u_rank", pick: 3,
      prompt: "Now rank your top three. Click them in order — biggest problem first.",
      help: "Only the ones you ticked above are worth ranking, but you can rank any of them.",
      options: [
        { v: "retrieval", title: "Words arrive too slowly" },
        { v: "vocab",     title: "Words missing entirely" },
        { v: "translate", title: "Translating from Chinese" },
        { v: "pron",      title: "Doubt about pronunciation" },
        { v: "grammar",   title: "Fear of grammar mistakes" },
        { v: "expected",  title: "Not knowing the social script" },
        { v: "nothing",   title: "Nothing I want to say" },
        { v: "prefer",    title: "Preferring to listen" },
        { v: "tiring",    title: "People are tiring" },
        { v: "speed",     title: "Conversation outruns me" },
        { v: "judge",     title: "Watching myself too closely" },
        { v: "trail",     title: "Sentences that don’t finish" }
      ] },
    { type: "speak", id: "u_speak", seconds: 60, required: true,
      prompt: "Take the one you ranked first. Say it out loud in your own words, and give me one real example of a time it happened.",
      help: "You may jot notes first this time — that’s the point of the box below. Write the shape of it, then close the box and speak. Don’t read your notes aloud.",
      prep: { label: "Notes first (optional — write, then speak)",
              placeholder: "Where were you? Who were you talking to? What happened?" } }
  ],
  tutor: {
    measuring: "Differential diagnosis of the speaking problem, plus a write-then-speak comparison against Section 1.",
    listenFor: [
      "Retrieval vs vocabulary is the key fork: retrieval → timed fluency drills, 4/3/2 repetition, chunking. Vocabulary → depth work, collocation. Do not treat them alike.",
      "‘Expected/social script’ ticked → this is pragmatics teaching, not language teaching. Very common and very fixable.",
      "‘Tiring’ + ‘prefer to listen’ together → design shorter, denser speaking tasks rather than more of them. Fighting temperament will cost you the year.",
      "Compare this recording to Section 1: is he measurably more fluent with 60 seconds of notes? If yes, planning time is his single cheapest accommodation."
    ],
    probes: [
      "You ranked X first. When did it last happen — this week?",
      "Was that easier than the first recording? What did the notes actually do for you?"
    ]
  }
},

/* ========== 4. SOUND & RHYTHM ========== */
{
  id: "sound",
  short: "Sound & rhythm",
  eyebrow: "Section 4",
  title: "Being understood the first time",
  lede: "Not accent removal. Nobody needs that. What we care about is whether a stranger gets it on the first pass, without asking you to repeat.",
  items: [
    { type: "prose", html:
      "Read the passage below out loud while it records. Read at a normal pace — don’t slow down to be careful, because in real conversation you won’t. Read it twice if you want; the second one is the one I’ll listen to." },
    { type: "passage", html:
      "Last month I asked my friends whether they thought the tests were [[worth it]]. Three of them said yes; the rest just laughed. I told them I’d finished six practice sets and still felt completely unprepared.\n\n" +
      "“Well,” said Lin, “what exactly are you afraid of?”\n\n" +
      "I didn’t have a good answer. I still don’t." },
    { type: "speak", id: "so_read", seconds: 45, required: true,
      prompt: "Record yourself reading that passage aloud.",
      help: "Normal pace. Read the dialogue like a person talking, not like a list of words." },
    { type: "multi", id: "so_known",
      prompt: "Which of these do you already know you do? Choose any number.",
      help: "Every one of these is common for a Mandarin speaker, and every one is trainable. None of them is a sign of bad English.",
      options: [
        { v: "endings",  label: "Ending sounds go missing",
          note: "“asked” comes out as “ass”, “tests” as “tess”, “finished” as “finish”." },
        { v: "clusters", label: "Two or three consonants together are hard",
          note: "asked, months, sixth, worlds." },
        { v: "th",       label: "The th sounds — *think*, *whether*" },
        { v: "lnr",      label: "l / n / r blur into each other",
          note: "light–night, rice–lice." },
        { v: "vw",       label: "v and w swap",
          note: "very / wery." },
        { v: "ed_s",     label: "Past -ed and plural -s disappear in speech",
          note: "You write them correctly. Do you say them?" },
        { v: "wordstress", label: "[[stress|Stress]] lands on the wrong syllable in long words",
          note: "PHOtograph / phoTOgrapher / photoGRAPHic." },
        { v: "rhythm",   label: "Everything comes out at the same speed and volume",
          note: "English squashes the unimportant words and stretches the important ones. Mandarin doesn’t." },
        { v: "intonation", label: "My questions sound like statements" },
        { v: "chunk",    label: "I pause in odd places, or don’t pause at all",
          note: "[[thought group|Thought groups]]." },
        { v: "quiet",    label: "People ask me to repeat because I’m too quiet, not because I’m unclear",
          note: "Volume is a separate problem from pronunciation — and an easier one." },
        { v: "none",     label: "None of these. I get understood fine." }
      ] },
    { type: "single", id: "so_repeat",
      prompt: "How often does someone ask you to repeat yourself in English?",
      options: [
        { v: "never",   label: "Almost never." },
        { v: "rare",    label: "Occasionally, with strangers." },
        { v: "often",   label: "Often enough that I notice it." },
        { v: "always",  label: "Constantly, and it makes me want to stop talking." },
        { v: "unknown", label: "I don’t speak to enough people to know." }
      ] },
    { type: "single", id: "so_correct",
      prompt: "When your pronunciation slips in a session, what do you want me to do?",
      help: "This is a real setting I will change. Choose what will actually help, not what sounds hardworking.",
      options: [
        { v: "now",     label: "Stop me and fix it right then.",
          note: "Fastest correction, but it breaks your flow every time." },
        { v: "pause",   label: "Wait for the end of my sentence, then fix it." },
        { v: "after",   label: "Note it, tell me at the end of the task.",
          note: "Protects fluency; you fix it in review instead." },
        { v: "blocking",label: "Only when it actually stopped you being understood.",
          note: "Everything else you let go." },
        { v: "vary",    label: "Depends on the task — correct in drills, leave me alone in conversation." }
      ] }
  ],
  tutor: {
    measuring: "Intelligibility baseline on a passage seeded for L1-Mandarin features, plus his own awareness of them.",
    listenFor: [
      "The passage is loaded: *asked* (-skt), *tests were* (-sts + linking), *months*, *finished*, *laughed* (-ft), *whether/thought/three/the*, *Lin* (l+n in one syllable), and the wh-question ‘what exactly are you afraid of?’ for rising/falling contour.",
      "Final-consonant deletion and cluster reduction are usually the highest-yield fix: they cost more intelligibility per instance than any vowel.",
      "Syllable-timing: if function words (were, of, the, a) are as long as content words, teach compression before anything segmental.",
      "‘I still don’t.’ — does he stress *don’t*? Contrastive stress carries the whole meaning of that line.",
      "Note volume separately. Shy students are frequently mis-heard for loudness, not articulation, and get told they have an accent problem they don’t have."
    ],
    probes: [
      "Play the recording back to him and ask him to mark where *he* would ask someone to repeat.",
      "Read the last line three ways — stress *still*, *don’t*, *I*. Which one means what you meant?"
    ]
  }
},

/* ========== 5. PRAGMATICS ========== */
{
  id: "pragmatics",
  short: "What people expect",
  eyebrow: "Section 5",
  title: "The rules nobody writes down",
  lede: "Most of what makes speaking uncomfortable isn’t vocabulary. It’s not knowing what the other person is expecting you to say.",
  items: [
    { type: "single", id: "p_swing",
      prompt: "A teacher emails you: “Could you swing by my office sometime this week?” What is this?",
      help: "“Swing by” is an [[idiom]]. But the harder question is the [[register]].",
      options: [
        { v: "casual_opt",  label: "Casual, and optional — she’s offering, not asking." },
        { v: "casual_req",  label: "Casually worded, but it’s a request. You should go." },
        { v: "formal_req",  label: "A formal summons, softened." },
        { v: "trouble",     label: "You’re probably in trouble." },
        { v: "unsure",      label: "I genuinely can’t tell, and that’s the problem." }
      ] },
    { type: "single", id: "p_disagree",
      prompt: "In a [[seminar]], another student says something you believe is wrong. Which response sounds *right* in that room?",
      help: "Not politest. Not most correct. The one a native student would actually produce.",
      options: [
        { v: "a", label: "“That’s wrong. The data says the opposite.”",
          note: "" },
        { v: "b", label: "“Hmm, I’m not sure I agree — doesn’t the data point the other way?”" },
        { v: "c", label: "“Sorry, maybe I misunderstood, and I could be completely wrong, but possibly the data might be slightly different?”" },
        { v: "d", label: "Say nothing and check afterward." }
      ] },
    { type: "single", id: "p_disagree_you",
      prompt: "And which one would you actually produce?",
      help: "If it’s a different letter from the one above, that difference is a whole semester’s work — and a very normal one.",
      options: [
        { v: "a", label: "A — the direct one." },
        { v: "b", label: "B — one [[hedge]], then the point." },
        { v: "c", label: "C — heavily softened." },
        { v: "d", label: "D — nothing." }
      ] },
    { type: "single", id: "p_proud",
      prompt: "An interviewer asks: “What are you most proud of?” Which is closest to what you’d say?",
      help: "This one is culturally loaded. In a US or UK interview, [[self-promotion]] is not rudeness — it’s the expected format, and modesty reads as having nothing to report. That’s an arbitrary rule, not a better value system. But it is the rule in the room.",
      options: [
        { v: "deflect", label: "“Nothing really. I just did what I was supposed to do.”",
          note: "[[deflect|Deflection]]. Polite at home; reads as empty in an interview." },
        { v: "flat",    label: "“I got first place in a robotics competition.”",
          note: "The fact, with no story around it." },
        { v: "story",   label: "“Probably our robotics project — I rewrote the control code twice and it finally held up under load.”",
          note: "Fact plus evidence plus a hint of the effort." },
        { v: "big",     label: "“I’m proud of how much I led that team — I was the reason we placed.”",
          note: "Confident. In some rooms, too much." },
        { v: "blank",   label: "I’d go blank." }
      ] },
    { type: "single", id: "p_proud_feel",
      prompt: "Which of those felt uncomfortable to read?",
      options: [
        { v: "none",   label: "None of them." },
        { v: "story",  label: "The third one already felt like bragging." },
        { v: "big",    label: "Only the last one." },
        { v: "all",    label: "Talking about myself at all is the uncomfortable part." }
      ] },
    { type: "single", id: "p_smalltalk",
      prompt: "Someone in line says, “Crazy weather, huh?” What is that person asking for?",
      help: "[[small talk|Small talk]] has a function, and it isn’t information.",
      options: [
        { v: "info",   label: "Information about the weather." },
        { v: "signal", label: "A signal that you’re a safe, friendly person. Any answer works, as long as you answer." },
        { v: "convo",  label: "A full conversation." },
        { v: "nothing",label: "Nothing. It’s noise and can be ignored." }
      ] },
    { type: "single", id: "p_repair",
      prompt: "You’ve missed what someone said. Twice. They’re about to say it a third time. What do you say?",
      help: "Conversation [[repair]] is a skill with fixed phrases. Most students only own one of them, and it’s usually “Sorry, what?”",
      options: [
        { v: "pardon", label: "“Sorry — what?”",
          note: "Third time, this gets a straight repeat, and you may miss it again." },
        { v: "sorry",  label: "“Sorry, I still didn’t catch that.”" },
        { v: "target", label: "“Sorry — you want me to meet you *where*?”",
          note: "Names the exact piece you lost. They repeat only that, slower." },
        { v: "nod",    label: "Nod and hope it wasn’t important." }
      ] },
    { type: "speak", id: "p_speak", seconds: 45, required: true,
      prompt: "Answer the interviewer for real: “What are you most proud of?” Forty-five seconds.",
      help: "Something you’re actually proud of. Not the version you think an admissions officer wants.",
      prep: { label: "Notes first (optional)", placeholder: "What was it, what did you do, what was hard about it" } }
  ],
  tutor: {
    measuring: "Pragmatic competence and the gap between recognition and production — plus the culturally-loaded self-promotion item.",
    listenFor: [
      "p_disagree vs p_disagree_you: recognition ahead of production is the normal and highly teachable pattern. Same letter = no gap; teach elsewhere.",
      "Over-hedging (option C) is the classic high-proficiency Mandarin-L1 move and it costs credibility in seminars. Teach the one-hedge rule: soften once, then commit.",
      "On the proud item, watch for the deflection reflex. Don’t frame it as a character flaw — frame it as a register switch he can turn on for interviews and off everywhere else.",
      "In the recording: does he give a fact with no evidence? Teach the claim → evidence → so-what shape. It transfers straight into the personal statement."
    ],
    probes: [
      "Which of those four disagreement answers would your Chinese-speaking self choose in Chinese?",
      "If bragging is off the table, what could you say instead that’s still true and still lands?"
    ]
  }
},

/* ========== 6. WHERE THIS IS GOING ========== */
{
  id: "future",
  short: "Where this goes",
  eyebrow: "Section 6",
  title: "What is English for, for you?",
  lede: "You don’t have to have decided. But what we practice this year should depend on which futures are still open.",
  items: [
    { type: "single", id: "f_settled",
      prompt: "How settled is your plan for after graduation?",
      options: [
        { v: "decided", label: "Decided and moving. I know where I’m going." },
        { v: "leaning", label: "Leaning one way, not committed." },
        { v: "two",     label: "Two real options, genuinely undecided." },
        { v: "open",    label: "Wide open." },
        { v: "others",  label: "Other people are deciding it, more than I am." }
      ] },
    { type: "multi", id: "f_options",
      prompt: "Which of these are still [[live option|live options]]?",
      help: "Tick everything that hasn’t been ruled out — including ones you’d rather not think about.",
      options: [
        { v: "us_uni",   label: "College in the US" },
        { v: "uk_ca_au", label: "University in the UK, Canada, or Australia" },
        { v: "hk_sg",    label: "University in Hong Kong or Singapore" },
        { v: "cn_uni",   label: "University in mainland China" },
        { v: "gap",      label: "A gap year" },
        { v: "work",     label: "Working, at least for a while" },
        { v: "unknown",  label: "I honestly don’t know yet" }
      ] },
    { type: "multi", id: "f_tests",
      prompt: "Which tests, if any, are on your calendar this year?",
      options: [
        { v: "toefl",  label: "TOEFL" },
        { v: "ielts",  label: "IELTS" },
        { v: "duo",    label: "Duolingo English Test" },
        { v: "sat",    label: "SAT / ACT" },
        { v: "ap",     label: "AP exams" },
        { v: "gaokao", label: "Gaokao" },
        { v: "none",   label: "None" },
        { v: "unsure", label: "Not sure yet" }
      ] },
    { type: "single", id: "f_test_weight",
      prompt: "How much of our year should go to test preparation?",
      help: "Be honest even if the honest answer is “most of it”.",
      options: [
        { v: "none",  label: "None. I’ll handle tests elsewhere." },
        { v: "little",label: "A little — technique only, when a date is close." },
        { v: "third", label: "About a third." },
        { v: "half",  label: "Half or more. It’s the priority." },
        { v: "unsure",label: "Depends on decisions I haven’t made." }
      ] },
    { type: "text", id: "f_scene", rows: 4,
      prompt: "Six years from now, name one situation where you most want to *not* be the quiet one.",
      help: "A specific room, with specific people in it. This is the question I care most about on this page — take a minute over it.",
      placeholder: "e.g. “A lab meeting where I’m the one presenting the result…”" },
    { type: "single", id: "f_scene_dist",
      prompt: "How far is today’s English from being able to hold your own in that room?",
      help: "[[hold your own|Hold your own]] — perform as well as the others there.",
      options: [
        { v: "close",  label: "Close. It’s mostly confidence." },
        { v: "mid",    label: "A real distance, but a crossable one." },
        { v: "far",    label: "Far. I can’t picture myself doing it yet." },
        { v: "unclear",label: "I can’t tell, because I’ve never tried anything like it." }
      ] }
  ],
  tutor: {
    measuring: "Goal clarity, decision pressure, and one concrete future scene to anchor the year to.",
    listenFor: [
      "‘Other people are deciding it’ — if he picks that, motivation for the whole year is external, and every task needs to earn its place with him personally.",
      "The f_scene answer is the single most useful sentence on this page. Put it on the wall. Every task this year should be traceable to it.",
      "If test prep is heavy AND speaking is the weak area, be explicit that speaking-section scores and real fluency are not the same target, and decide which one you’re buying."
    ],
    probes: [
      "Read me your six-years-from-now sentence out loud. (Then: what stopped you writing something more ambitious?)",
      "What would have to be true for that room to feel possible?"
    ]
  }
},

/* ========== 7. TOPICS ========== */
{
  id: "topics",
  short: "What you’d talk about",
  eyebrow: "Section 7",
  title: "Where you already have something to say",
  lede: "Nobody is fluent about a topic they don’t care about. The fastest route to better speaking usually runs through subjects where you’re already the [[authority]] in the room.",
  items: [
    { type: "lines", id: "t_expert", count: 3,
      prompt: "List three things you know more about than I do.",
      help: "A game, a machine, a band, a [[niche]] of history, a way of building something. It does not have to be respectable or academic. It has to be true.",
      placeholders: ["1", "2", "3"] },
    { type: "single", id: "t_length",
      prompt: "Take the first one. How long could you talk about it with no preparation?",
      options: [
        { v: "hours",  label: "As long as you let me." },
        { v: "ten",    label: "Ten minutes, easily." },
        { v: "few",    label: "A few minutes." },
        { v: "short",  label: "A minute, then I’d run out." },
        { v: "chinese",label: "A long time in Chinese. Much less in English." }
      ] },
    { type: "speak", id: "t_speak", seconds: 90, required: true,
      prompt: "Explain that first thing to me for ninety seconds, as if I know nothing about it.",
      help: "You are the expert here and I am the beginner. Teach me. If you need a word you don’t have, [[talk around|talk around it]] instead of stopping — that’s a skill, not a failure.",
      prep: { label: "Notes first (optional)", placeholder: "Three things I’d need to know first…" } },
    { type: "single", id: "t_compare",
      prompt: "Compare that to the very first recording you made today. Which was easier?",
      options: [
        { v: "this_much", label: "This one, by a long way." },
        { v: "this_bit",  label: "This one, slightly." },
        { v: "same",      label: "About the same." },
        { v: "first",     label: "The first one was easier." }
      ] },
    { type: "text", id: "t_why", rows: 3,
      prompt: "Why? What was different?",
      help: "This is the most useful thing you’ll write today, so don’t rush it.",
      placeholder: "" },
    { type: "single", id: "t_pref",
      prompt: "So how should we choose topics this year?",
      options: [
        { v: "mine",   label: "Mostly things I already care about. I’ll speak more if I care." },
        { v: "school", label: "Mostly things I’ll meet in college or at work, even when they bore me." },
        { v: "mix",    label: "A mix — my topics to build fluency, their topics to build range." },
        { v: "you",    label: "You choose. I don’t want to have to think about it." }
      ] },
    { type: "multi", id: "t_avoid",
      prompt: "Anything you’d rather not spend a year on?",
      help: "Ticking these costs you nothing. I’d rather know now.",
      options: [
        { v: "personal", label: "Talking about my own feelings or family" },
        { v: "debate",   label: "Debating or arguing positions" },
        { v: "roleplay", label: "Role-play and pretending to be someone else" },
        { v: "news",     label: "Current events and politics" },
        { v: "lit",      label: "Literature and poetry" },
        { v: "presents", label: "Presenting to an audience" },
        { v: "smalltalk",label: "[[small talk|Small talk]] practice" },
        { v: "games",    label: "Games and competitive activities" },
        { v: "nothing",  label: "Nothing is [[off limits]]" }
      ] }
  ],
  tutor: {
    measuring: "The expertise lever — whether topic ownership unlocks fluency that anxiety otherwise blocks.",
    listenFor: [
      "Compare t_speak with b_summer directly, in front of him. If the expert monologue is markedly more fluent, you’ve proved the mechanism and you can build the year on it: content-first speaking, expertise before exposure.",
      "Explaining-to-a-novice removes social exposure and replaces it with authority. For a shy student this is the highest-yield speaking format there is — use it before you use conversation.",
      "If he’s equally halting on his own topic, the constraint is retrieval speed rather than motivation, and the plan changes.",
      "Take his avoid-list seriously and visibly. Honouring it once buys you enormous compliance later."
    ],
    probes: [
      "Play both recordings back to back. Ask him what he hears.",
      "Could you teach me that for ten minutes next week, and I ask questions?"
    ]
  }
},

/* ========== 8. DESIGN THE YEAR ========== */
{
  id: "design",
  short: "Design the year",
  eyebrow: "Section 8",
  title: "Choose what this year is about",
  lede: "Ten things we could work on. We cannot do all ten well, and pretending otherwise is how a year gets away from you.",
  items: [
    { type: "rank", id: "d_rank", pick: 4,
      prompt: "Rank your top four. Click them in order.",
      help: "First click = most important.",
      options: [
        { v: "fluency",  title: "Fluency under pressure",
          note: "Saying more, faster, without freezing. Speed and length of your [[run of speech]]." },
        { v: "pron",     title: "Pronunciation and rhythm",
          note: "Being understood the first time by someone who doesn’t know you." },
        { v: "interview",title: "Interviews and presentations",
          note: "Planned speaking, to people who are judging it." },
        { v: "convo",    title: "Conversation and [[small talk]]",
          note: "Unplanned speaking with people you don’t know." },
        { v: "academic", title: "Academic discussion",
          note: "Seminars, group projects, disagreeing without being [[blunt]]." },
        { v: "listen",   title: "Listening to real speech",
          note: "Fast, accented, overlapping, unhelpful." },
        { v: "writing",  title: "Writing [[polish]]",
          note: "Style, voice, [[concision]]. Already your strongest area." },
        { v: "vocab",    title: "Vocabulary range",
          note: "Precision, collocation, [[idiom]] — sounding like you chose the word." },
        { v: "test",     title: "Test technique",
          note: "TOEFL / IELTS / SAT scoring, timing, format." },
        { v: "admin",    title: "Getting things done in English",
          note: "Emails, phone calls, forms, asking for help, [[office hours]]." }
      ] },
    { type: "single", id: "d_drop",
      prompt: "Now the harder one: which would you drop entirely if you had to?",
      help: "Choosing nothing here is also an answer, but a less useful one.",
      options: [
        { v: "fluency",  label: "Fluency under pressure" },
        { v: "pron",     label: "Pronunciation and rhythm" },
        { v: "interview",label: "Interviews and presentations" },
        { v: "convo",    label: "Conversation and small talk" },
        { v: "academic", label: "Academic discussion" },
        { v: "listen",   label: "Listening to real speech" },
        { v: "writing",  label: "Writing polish" },
        { v: "vocab",    label: "Vocabulary range" },
        { v: "test",     label: "Test technique" },
        { v: "admin",    label: "Getting things done in English" },
        { v: "none",     label: "I wouldn’t drop any of them." }
      ] },
    { type: "text", id: "d_success", rows: 4,
      prompt: "Finish this sentence: “In June, I’ll know this year worked if I can ___.”",
      help: "One sentence. It has to be something you could *watch yourself* do — not “feel more confident”, but the thing you’d be doing while feeling it.",
      placeholder: "In June, I’ll know this year worked if I can…" }
  ],
  tutor: {
    measuring: "His stated curriculum priorities, and how well they match the diagnosis in Sections 3–5.",
    listenFor: [
      "Where his ranking contradicts the diagnosis — e.g. ranking writing first when writing is already strong — name the contradiction out loud and let him decide. He’s a senior; the choice can genuinely be his.",
      "The drop question is where the real priorities show. What someone will give up is more informative than what they want.",
      "d_success must be observable. If it comes back as ‘be more confident’, push once for the behavior underneath it, then keep the revised version."
    ],
    probes: [
      "You ranked X first but in Section 3 you told me Y was the real problem. Talk me through that.",
      "What’s the smallest version of your June sentence that we could test by October?"
    ]
  }
},

/* ========== 9. HOW WE WORK ========== */
{
  id: "contract",
  short: "How we work",
  eyebrow: "Section 9",
  title: "The working agreement",
  lede: "These are settings I will actually change. Answer them for the version of you that shows up tired on a Thursday, not the ideal version.",
  items: [
    { type: "sliders", id: "c_split", total: 100,
      prompt: "How would you divide an ideal hour with me?",
      help: "Drag until it totals 100. It doesn’t have to be what you think I want to hear.",
      rows: [
        { v: "speaking", label: "Speaking" },
        { v: "listening",label: "Listening" },
        { v: "reading",  label: "Reading" },
        { v: "writing",  label: "Writing" },
        { v: "grammar",  label: "Grammar & vocabulary" }
      ] },
    { type: "single", id: "c_silence",
      prompt: "I ask a question. You need time. What should I do?",
      help: "The most useful question here. Most teachers wait about one second, which is far too short.",
      options: [
        { v: "wait",     label: "Wait. Say nothing. I’ll get there." },
        { v: "wait_long",label: "Wait, and don’t take my silence as a request for help." },
        { v: "rephrase", label: "[[rephrase|Rephrase]] the question." },
        { v: "starter",  label: "Give me a [[sentence starter]] to begin with." },
        { v: "chinese",  label: "Let me say it in Chinese first, then build it in English." },
        { v: "move",     label: "Move on. Come back to it later." }
      ] },
    { type: "single", id: "c_correct",
      prompt: "And grammar correction in free speech?",
      options: [
        { v: "all",     label: "Correct everything. I want it accurate." },
        { v: "pattern", label: "Only mistakes I make repeatedly." },
        { v: "meaning", label: "Only when it changed my meaning." },
        { v: "end",     label: "Save it all for the end and give me a list." },
        { v: "none",    label: "Leave free speech alone entirely." }
      ] },
    { type: "single", id: "c_record",
      prompt: "Would you record two minutes of yourself speaking each week, for the two of us only?",
      help: "It is the single most effective homework for spoken English, and the one most students refuse. A straight no is fine and I won’t ask again.",
      options: [
        { v: "yes",     label: "Yes." },
        { v: "yes_soft",label: "Yes, if it’s short and there’s a prompt to answer." },
        { v: "maybe",   label: "I’d try it for a month." },
        { v: "no_hear", label: "No — I can’t stand hearing my own voice." },
        { v: "no",      label: "No." }
      ] },
    { type: "single", id: "c_homework",
      prompt: "Realistic homework per week, outside sessions?",
      help: "Realistic. Not aspirational.",
      options: [
        { v: "0",   label: "None. The session is what I have." },
        { v: "20",  label: "Twenty minutes." },
        { v: "45",  label: "Forty-five minutes." },
        { v: "90",  label: "An hour and a half." },
        { v: "more",label: "More, if it’s clearly worth it." }
      ] },
    { type: "multi", id: "c_hw_kind",
      prompt: "What kind of homework do you actually complete?",
      help: "Judging by the last three years, not by intentions.",
      options: [
        { v: "writing", label: "Writing tasks" },
        { v: "reading", label: "Reading with questions" },
        { v: "video",   label: "Watching something and reacting to it" },
        { v: "record",  label: "Recording myself" },
        { v: "drill",   label: "Short daily drills" },
        { v: "vocab",   label: "Vocabulary lists" },
        { v: "project", label: "One long project over weeks" },
        { v: "none",    label: "Honestly, very little of it" }
      ] },
    { type: "single", id: "c_pace",
      prompt: "In sessions, do I push you too hard, not hard enough, or about right?",
      help: "Three years in, you can say this plainly.",
      options: [
        { v: "hard",  label: "Too hard sometimes." },
        { v: "right", label: "About right." },
        { v: "soft",  label: "Not hard enough. I get away with too much." },
        { v: "varies",label: "It varies too much between sessions." }
      ] },
    { type: "text", id: "c_open", rows: 4, optional: true,
      prompt: "Anything you’ve wanted to say about how these sessions go, and haven’t?",
      help: "Including the small annoying things. Especially those.",
      placeholder: "" }
  ],
  tutor: {
    measuring: "The working contract. Every answer here is a lever you can pull in session one.",
    listenFor: [
      "c_silence is the highest-value answer on the page. If he wants silence, extend your wait time to 5–7 seconds and resist filling it — for a shy student, being rescued too early teaches him that not answering works.",
      "‘Let me say it in Chinese first’ is a legitimate technique (L1 as scaffold for concept, then re-encode), not a concession. Use it deliberately and fade it.",
      "If c_record is no-because-I-hate-my-voice, that’s not laziness; it’s an extremely common aversion. Consider playback of *your* voice first, or transcript-only review of his recordings.",
      "Compare c_hw_kind against what he’s actually returned over three years. Set the homework budget to the honest number and protect it."
    ],
    probes: [
      "Say the last question out loud instead of typing it.",
      "When I waited last time and you got there — was that better or worse than being given the word?"
    ]
  }
},

/* ========== 10. CLOSING ========== */
{
  id: "closing",
  short: "Last recording",
  eyebrow: "Section 10",
  title: "One minute, to June",
  lede: "Last one. Then you’re done.",
  items: [
    { type: "prose", html:
      "It’s next June. The year worked. Tell me what you can do in English that you can’t do today — in the present tense, as if it’s already true. “I can…”\n\n" +
      "We’re going to listen to this again in June. That’s not a threat; it’s the most honest measurement either of us will get." },
    { type: "speak", id: "z_june", seconds: 60, required: true,
      prompt: "One minute. Present tense. “I can…”",
      help: "Say it as if it’s true, because saying it in the present tense is harder and more interesting than saying it as a wish.",
      prep: { label: "Notes first (optional)", placeholder: "I can… / I can… / I can…" } },
    { type: "text", id: "z_last", rows: 3, optional: true,
      prompt: "Anything this survey didn’t ask that it should have?",
      placeholder: "" }
  ],
  tutor: {
    measuring: "Aspiration, in his own voice, dated and stored.",
    listenFor: [
      "Present tense vs conditional. If he slides into ‘I would like to’, that hedge is worth noticing out loud — gently.",
      "Are the ‘I can’ statements observable? Store this file and put a June replay on the calendar, next to a re-recording of Section 1’s prompt."
    ],
    probes: [
      "Which of those is the one you’d be most annoyed to still not have in June?"
    ]
  }
}

];
