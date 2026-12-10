/**
 * Generates the static search landing pages in public/<slug>/index.html and public/sitemap.xml.
 * Edit the PAGES list below, then run: npm run seo:pages
 *
 * These pages are plain HTML (no JavaScript needed) so search engines can read them directly.
 * Each one explains one use of Koma Kit and links to the editor at "/".
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SITE = 'https://komakit.site';
const PUBLIC_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const TODAY = new Date().toISOString().slice(0, 10);

/** Answers shared by every page (all true for the app as built). */
const COMMON_FAQ = [
  [
    'Is Koma Kit really free?',
    'Yes. Every feature is free, with no trial, no premium plan and no watermark on your downloads.',
  ],
  [
    'Do I need to sign up or log in?',
    'No. There is no account. Open the site and start editing straight away.',
  ],
  [
    'Are my photos uploaded anywhere?',
    'No. Your photos and videos are edited inside your own browser and never leave your device. Saved templates are stored in your browser too.',
  ],
  [
    'Does it work on my phone?',
    'Yes. Koma Kit works in the browser on Android phones, iPhones, tablets and computers. Nothing to install.',
  ],
];

const PAGES = [
  {
    slug: 'free-photo-editor',
    /** Where the page's buttons go (the editor opens that tool). */
    cta: '/',
    title: 'Free Online Photo Editor – No Sign-Up, No Watermark | Koma Kit',
    description:
      'Free online photo editor that works in your browser. Add text, stickers, borders, glow and shadows, adjust colors, crop and download in HD. No login, no watermark, no uploads.',
    h1: 'Free online photo editor',
    lead: 'Edit photos right in your browser: crop, adjust colors, add text, stickers, borders, glow and shadows, then download in high quality. No account, no watermark, and your photos stay on your device.',
    features: [
      [
        'Crop and resize',
        'Crop any photo and pick a size for Instagram, Stories, TikTok, YouTube thumbnails, X and Pinterest, or set your own.',
      ],
      ['Picture colors', 'Change brightness, contrast and saturation of each photo.'],
      [
        'Text with great fonts',
        'Bold titles in Bangers, Anton, Bebas Neue, Cinzel, Montserrat and more.',
      ],
      ['Stickers and logos', 'Add pictures and logos on top, then cut out just the part you want.'],
      [
        'Borders, glow and shadow',
        'Give photos and stickers borders, soft glows, drop shadows and faded edges.',
      ],
      ['HD download', 'Save as PNG or JPG, or as an MP4 video when your design has video clips.'],
    ],
    steps: [
      'Open the editor and add your photos.',
      'Crop, adjust colors and add text or stickers.',
      'Tap Download to save your picture.',
    ],
    faq: [
      [
        'Can I edit photos without downloading an app?',
        'Yes. Koma Kit runs in any modern browser, so there is nothing to install.',
      ],
    ],
  },
  {
    slug: 'photo-editor-no-sign-up',
    /** Where the page's buttons go (the editor opens that tool). */
    cta: '/',
    title: 'Photo Editor Without Login – Private, No Uploads | Koma Kit',
    description:
      'Edit photos online without login or sign-up. Koma Kit works fully in your browser, so your photos are never uploaded or shared. Free, no watermark.',
    h1: 'Photo editor without login or uploads',
    lead: 'Most online editors make you create an account and upload your photos to their servers. Koma Kit does neither: it edits everything inside your browser, so your pictures never leave your device.',
    features: [
      ['No account', 'No email, no password, no sign-up screen. Just open it and edit.'],
      ['No uploads', 'Photos and videos are processed on your own device, not on a server.'],
      ['No watermark', 'What you download is clean and yours to post anywhere.'],
      [
        'Saved in your browser',
        'Save designs as templates. They stay in your browser on your device.',
      ],
      [
        'Any device',
        'Works in the browser on Android, iPhone, tablets and computers. Nothing to install.',
      ],
      ['Full editor', 'Grids, collages, text, stickers, cut-outs, effects and HD downloads.'],
    ],
    steps: [
      'Open Koma Kit. No sign-up needed.',
      'Add photos from your phone or computer.',
      'Edit and download. Nothing is uploaded.',
    ],
    faq: [
      [
        'Does Koma Kit collect my photos?',
        'No. Your photos and videos are never sent to a server. Koma Kit uses Google Analytics and Vercel Analytics to count visits and see which pages people use, but they never see your photos.',
      ],
      [
        'Does Koma Kit use cookies?',
        'Only for visit statistics: Google Analytics sets cookies to count visitors and returning visitors. Koma Kit has no accounts, ads or tracking of what you edit.',
      ],
    ],
  },
  {
    slug: 'anime-poster-maker',
    /** Where the page's buttons go (the editor opens that tool). */
    cta: '/?open=templates',
    title: 'Anime Poster Maker – Free, No Sign-Up | Koma Kit',
    description:
      'Make anime posters, character edits and announcement graphics for free. Grid layouts, bold anime fonts, logos, glow and fades. Download in HD, no watermark.',
    h1: 'Free anime poster maker',
    lead: 'Create anime posters, character line-ups, season announcements and fan edits in minutes. Drop in your screenshots, add the show logo and a bold title, and download a sharp poster ready to post.',
    features: [
      [
        'Poster templates',
        'Start from ready layouts like group posters, news banners, honeycomb and polaroid scatter.',
      ],
      ['Panel grids', 'Split the poster into manga-style panels and drag the dividers to resize.'],
      [
        'Anime-style fonts',
        'Bangers, Anton, Bebas Neue, Permanent Marker and other bold title fonts.',
      ],
      [
        'Logos and cut-outs',
        'Add the anime logo or a character and cut it out from the background.',
      ],
      ['Glow, shadow and fades', 'Make characters pop with glows, drop shadows and faded edges.'],
      [
        'Sizes for every platform',
        'Instagram, Stories, TikTok, X, YouTube thumbnail and Pinterest.',
      ],
    ],
    steps: [
      'Pick a poster template or layout.',
      'Add your anime screenshots, logo and title.',
      'Download your poster as PNG or JPG.',
    ],
    faq: [
      [
        'Can I make anime edits with video?',
        'Yes. You can put video clips in the boxes and download the result as an MP4.',
      ],
    ],
  },
  {
    slug: 'anime-templates',
    /** Where the page's buttons go (the editor opens that tool). */
    cta: '/?open=templates',
    title: 'Free Anime Templates – Grids, Posters & Edits | Koma Kit',
    description:
      'Free anime templates for posts, posters and edits: panel grids, character line-ups, news banners and more. Customize online and download, no sign-up.',
    h1: 'Free anime templates',
    lead: 'Ready-made anime templates for Instagram, X, TikTok and YouTube: panel grids, character line-ups, news banners and collages. Fill them with your own pictures and make them yours.',
    features: [
      ['Grid templates', 'Manga-style panel grids from 2 to many boxes, fully adjustable.'],
      ['Character line-ups', 'Show off a cast or your top picks in one clean layout.'],
      ['News and announcement banners', 'Share season news, release dates and rankings.'],
      ['Save your own templates', 'Turn any design into your own template and reuse it.'],
      ['Card sheets', 'Put several cards or pictures on one sheet and download them together.'],
      ['Photo mosaic', 'Rebuild a character picture out of many small screenshots.'],
    ],
    steps: [
      'Open the Templates tab and pick one.',
      'Tap each box to add your pictures.',
      'Change the text, colors and size, then download.',
    ],
    faq: [
      [
        'Can I use these templates for my fan page?',
        'Yes. Make as many posts as you like and post them anywhere.',
      ],
    ],
  },
  {
    slug: 'photo-collage-maker',
    /** Where the page's buttons go (the editor opens that tool). */
    cta: '/?open=layout',
    title: 'Free Photo Collage Maker – Grid Layouts, No Sign-Up | Koma Kit',
    description:
      'Make photo collages online for free. Choose a grid layout, drag dividers, add text and stickers and download in HD. No watermark, no login, works on mobile.',
    h1: 'Free photo collage maker',
    lead: 'Put several photos into one picture with flexible grid layouts. Drag the dividers to resize boxes, add text and stickers, and download a high-quality collage for any social platform.',
    features: [
      ['Many grid layouts', 'From simple 2-photo splits to detailed multi-panel grids.'],
      ['Drag to resize', 'Move the lines between boxes to get the exact layout you want.'],
      ['Crop each photo', 'Zoom and position every photo inside its box.'],
      ['Gaps, corners and backgrounds', 'Set spacing, rounded corners and background colors.'],
      ['Video collages', 'Mix photos and video clips and export an MP4.'],
      [
        'Right size every time',
        'Presets for Instagram, Stories, TikTok, X, YouTube and Pinterest.',
      ],
    ],
    steps: [
      'Choose a grid layout.',
      'Add a photo to each box and crop it.',
      'Add text if you like and download.',
    ],
    faq: [
      [
        'How many photos can a collage have?',
        'Pick a layout with as many boxes as you need, from 2 photos up to large grids. You can also add more photos on top as stickers.',
      ],
    ],
  },
  {
    slug: 'photo-mosaic-maker',
    /** Where the page's buttons go (the editor opens that tool). */
    cta: '/?open=mosaic',
    title: 'Free Photo Mosaic Maker Online – No Sign-Up | Koma Kit',
    description:
      'Turn one picture into a mosaic made of many small photos. Free online photo mosaic maker with color matching. Runs in your browser, no uploads, no watermark.',
    h1: 'Free photo mosaic maker',
    lead: 'Rebuild a main picture out of dozens or hundreds of your own small photos. Koma Kit matches every tile to the colors of the main picture so the image stays recognisable up close and from far away.',
    features: [
      [
        'Smart color matching',
        'Each tile is chosen to fit the colors of its spot in the main picture.',
      ],
      ['Use your own tiles', 'Add as many small photos or screenshots as you like.'],
      ['Adjustable detail', 'Choose how many tiles go across for more or less detail.'],
      ['Avoid repeats', 'Optionally keep the same tile from sitting right next to itself.'],
      ['Private', 'All matching happens on your device. Nothing is uploaded.'],
      ['HD download', 'Save the finished mosaic as a large image.'],
    ],
    steps: [
      'Open Photo mosaic and pick the main picture.',
      'Add the small tile photos.',
      'Adjust the detail and download.',
    ],
    faq: [
      [
        'What is a photo mosaic?',
        'A big picture made of many small pictures. From far away you see the main image; up close you see every tile photo.',
      ],
    ],
  },
  {
    slug: 'gif-maker',
    /** Where the page's buttons go (the editor opens that tool). */
    cta: '/?open=gif',
    title: 'Free GIF Maker – Video to GIF with Captions, No Watermark | Koma Kit',
    description:
      'Turn any moment of a video into a GIF with a caption. Free online GIF maker that keeps GIFs under 15 MB for X. Runs in your browser, no sign-up, no uploads, no watermark.',
    h1: 'Free GIF maker',
    lead: 'Pick a moment from a video or an episode, add a meme caption and save it as a looping GIF ready to post. Everything happens in your browser, so your video never leaves your device.',
    features: [
      [
        'Video to GIF',
        'Open an MP4 or WebM video and choose exactly where the GIF starts and ends, up to 30 seconds.',
      ],
      [
        'Meme captions',
        'Add a caption at the top or bottom, in bold fonts like Anton, with any text and outline color.',
      ],
      [
        'Size and speed',
        'Choose 360p to 720p and 10 to 25 frames per second, and see how big the file will be before you save.',
      ],
      [
        'Under 15 MB for X',
        'Turn on "keep under 15 MB" and the size or speed is lowered only as much as needed to fit X’s GIF limit.',
      ],
      [
        'GIFs from your designs',
        'Save a whole design with video clips as a GIF, or make a GIF from one clip in a box.',
      ],
      ['Private', 'The video is read and turned into a GIF on your device. Nothing is uploaded.'],
    ],
    steps: [
      'Open the GIF maker and choose a video.',
      'Pick the moment and add a caption.',
      'Tap Make GIF to download it.',
    ],
    faq: [
      ['How long can a GIF be?', 'Up to 30 seconds. Shorter GIFs are smaller and easier to share.'],
      [
        'Does the GIF have sound?',
        'No. GIFs never have sound. To keep the sound, download your design as an MP4 video instead.',
      ],
    ],
  },
  {
    slug: 'video-editor',
    /** Where the page's buttons go (the editor opens that tool). */
    cta: '/?open=layout',
    title: 'Free Online Video Editor – No Watermark, No Sign-Up | Koma Kit',
    description:
      'Free online video editor in your browser. Trim clips, make video collages, add animated text, stickers and a voice note, and export MP4 in 1080p. No watermark, no uploads.',
    h1: 'Free online video editor',
    lead: 'Edit short videos for Reels, TikTok, Shorts and X right in your browser. Trim your clips, put several side by side, add animated text and stickers, and download an MP4 in up to 1080p, with no watermark.',
    features: [
      ['Trim to the frame', 'Set where each clip starts and ends, stepping one frame at a time.'],
      ['Video collages', 'Play several clips side by side in a grid, or mix clips with photos.'],
      [
        'Animated text',
        'Typewriter, word by word, pop and drop reveals, with wave, bounce, shake and pulse loops.',
      ],
      [
        'Timed text and stickers',
        'Make text and stickers appear and disappear at the moment you choose, with effects.',
      ],
      [
        'Sound and voice notes',
        'Keep or mute each clip’s sound, and record a voice note over your video.',
      ],
      ['MP4, WebM or GIF', 'Download MP4 or WebM in 720p or 1080p at 30 fps, or a looping GIF.'],
    ],
    steps: [
      'Pick a layout and add your video clips.',
      'Trim the clips and add text, stickers or a voice note.',
      'Download as MP4, WebM or GIF.',
    ],
    faq: [
      [
        'Can I take a still picture from a video?',
        'Yes. Grab frames lets you step through a video and save the frames you like as pictures.',
      ],
      [
        'Are my videos uploaded?',
        'No. Videos are read and exported on your own device, so even large clips never leave it.',
      ],
    ],
  },
  {
    slug: 'background-remover',
    /** Where the page's buttons go (the editor opens that tool). */
    cta: '/?open=remove-bg',
    title: 'Free Background Remover – AI, No Uploads, No Watermark | Koma Kit',
    description:
      'Remove the background from photos and anime characters for free. AI cut-out that runs on your device, so pictures are never uploaded. Do many pictures at once. No sign-up.',
    h1: 'Free background remover',
    lead: 'Cut people, pets, products and anime characters out of their background in a few seconds. The AI runs on your own device, so your pictures are never uploaded, and the result has no watermark.',
    features: [
      [
        'Photos and anime',
        'Two AI models: one for people, pets and things, one for anime and drawn characters.',
      ],
      ['On your device', 'The cut-out happens in your browser. Nothing is uploaded to a server.'],
      ['Many at once', 'Remove the background from every picture in a design in one go.'],
      ['Clean up by tapping', 'Tap any leftover spot or a background color to remove it too.'],
      ['Blur instead', 'Keep the background but blur and darken it so the subject stands out.'],
      [
        'Use the cut-out',
        'Put the cut-out on a new background, in front of text, or into a poster.',
      ],
    ],
    steps: [
      'Open the tool and choose a picture.',
      'Pick Photo or Anime and let it cut out the background.',
      'Tap leftovers away, then use or download the result.',
    ],
    faq: [
      [
        'Why does it download something the first time?',
        'The AI model is downloaded once and kept on your device, so later cut-outs are quick and work without sending your pictures anywhere. Wi-Fi is best for that first download.',
      ],
      [
        'Does it work on anime screenshots?',
        'Yes. Pick the anime model for anime and drawn characters; it is made for them.',
      ],
    ],
  },
  {
    slug: 'object-remover',
    /** Where the page's buttons go (the editor opens that tool). */
    cta: '/?open=remove-object',
    title: 'Free Object Remover – Erase Text, Logos & People | Koma Kit',
    description:
      'Remove unwanted objects, text, logos and people from photos for free. Paint over them and AI fills the gap. Runs on your device, no uploads, no sign-up, no watermark.',
    h1: 'Free object remover',
    lead: 'Paint over something you don’t want in a photo, like text, a logo or a person in the background, and AI fills the spot in to match the picture around it.',
    features: [
      ['Paint to remove', 'Brush over what you want gone and choose the brush size for the job.'],
      ['AI fill', 'The gap is filled in to match the picture around it.'],
      [
        'Text, logos and people',
        'Works best on small things: captions, logos, signs, people in the back.',
      ],
      ['Go again', 'Paint over any leftovers and run it again until it looks right.'],
      ['On your device', 'The AI runs in your browser. Your photo is never uploaded.'],
      ['Keep editing', 'Then crop, upscale, add text or put the photo into a collage.'],
    ],
    steps: [
      'Open the tool and choose a picture.',
      'Paint over what to remove.',
      'Let AI fill it in, then keep editing or download.',
    ],
    faq: [
      [
        'Can it remove big things?',
        'Small things work best. Large areas can come out smeared, so remove them a piece at a time.',
      ],
      [
        'Why does it download something the first time?',
        'The AI model is downloaded once and kept on your device, so your photos never have to be sent anywhere.',
      ],
    ],
  },
  {
    slug: 'image-upscaler',
    /** Where the page's buttons go (the editor opens that tool). */
    cta: '/?open=upscale',
    title: 'Free AI Image Upscaler for Anime & Art – 4×, No Uploads | Koma Kit',
    description:
      'Make small or blurry anime pictures, screenshots and drawings 2× or 4× larger and sharper with AI. Runs on your device, no uploads, no sign-up, no watermark.',
    h1: 'Free AI image upscaler for anime and art',
    lead: 'Turn a small or blurry anime screenshot, fan art or drawing into a larger, sharper picture that looks clean in a big poster. The AI runs on your own device, so your pictures are never uploaded.',
    features: [
      [
        '2× or 4× larger',
        'Make a picture twice or four times bigger, up to 4096 pixels on its longest side.',
      ],
      [
        'Made for anime and art',
        'The Real-ESRGAN anime model keeps lines crisp and colors flat instead of smudging them.',
      ],
      [
        'Compare before you use it',
        'A close-up shows the original next to the sharper version. Tap any spot to check it.',
      ],
      ['Transparency kept', 'Cut-out characters and logos stay cut out after upscaling.'],
      ['On your device', 'Upscaling happens in your browser. Nothing is sent to a server.'],
      [
        'Straight into your design',
        'The sharper picture replaces the small one in your poster or collage. Undo brings the original back.',
      ],
    ],
    steps: [
      'Open the tool and choose a picture.',
      'Pick 2× or 4× and compare the close-up.',
      'Use the sharper picture in your design.',
    ],
    faq: [
      [
        'Does it work on real photos?',
        'It is made for anime, cartoons and drawn pictures. Photos of people and places can come out looking painted.',
      ],
      [
        'Why does it download something the first time?',
        'The AI model is downloaded once and kept on your device, so later upscales start straight away and your pictures never leave it.',
      ],
      [
        'How long does it take?',
        'A few seconds on a computer. Large pictures can take up to a minute on a phone.',
      ],
    ],
  },
  {
    slug: 'photo-to-manga',
    /** Where the page's buttons go (the editor opens that tool). */
    cta: '/?open=manga-filter',
    title: 'Photo to Manga Filter – Turn Any Picture into Manga Art, Free | Koma Kit',
    description:
      'Turn a photo or anime screenshot into black-and-white manga art with ink outlines, solid blacks and screentone dots. Free, runs on your device, no uploads, no sign-up, no watermark.',
    h1: 'Photo to manga filter',
    lead: 'Turn a photo, selfie or anime screenshot into a black-and-white manga panel: ink outlines along the edges, solid blacks in the shadows and printed screentone dots for everything in between. It runs in your browser, so your pictures are never uploaded.',
    features: [
      [
        'Ink outlines',
        'Clean black lines along the edges, from light sketch lines to bold inking.',
      ],
      [
        'Screentone dots or lines',
        'Mid-tones become printed dots or lines on a 45° grid, like a real manga page.',
      ],
      [
        'Solid blacks',
        'Hair, shadows and dark clothes turn into solid ink, so the picture reads at a glance.',
      ],
      [
        'Works on dull photos',
        'The light range is stretched first, so even a gray, low-contrast photo gets clear blacks and white paper.',
      ],
      [
        'Live preview',
        'Change the dot size, brightness, outlines and blacks and see the result straight away.',
      ],
      [
        'Straight into your design',
        'Add speech bubbles, speed lines and text, or put it in a manga collage. Undo brings the original back.',
      ],
    ],
    steps: [
      'Open the filter and choose a photo.',
      'Set the outlines, dots and blacks.',
      'Add speech bubbles and download your manga panel.',
    ],
    faq: [
      [
        'Is the manga filter free?',
        'Yes. No sign-up and no watermark, and it works on phones and computers.',
      ],
      [
        'Are my photos uploaded?',
        'No. The filter runs in your browser, so the picture never leaves your device.',
      ],
      [
        'Which photos work best?',
        'Clear photos with good light and a simple background. Faces close up and outdoor scenes come out especially well.',
      ],
      [
        'Can I make a whole manga page?',
        'Yes. Put several pictures in a manga layout with slanted panels, use the filter on each one, then add speech bubbles.',
      ],
    ],
  },
  {
    slug: 'photo-signature-resizer',
    /** Where the page's buttons go (the editor opens that tool). */
    cta: '/?open=form-photo',
    title: 'Photo & Signature Resizer for Forms – 3.6 × 5 cm, 10–15 KB JPG, Free | Koma Kit',
    description:
      'Resize your photo to 3.6 × 5 cm and signature to 7.5 × 2.5 cm, and compress the JPG to 10–15 KB for job and exam application forms like OJAS. Free, no upload, works on phones.',
    h1: 'Photo & signature resizer for online forms',
    lead: 'Job and exam application forms ask for a photo of an exact size, like 3.6 × 5 cm, and a file between 10 and 15 KB. Choose your photo or scanned signature, move it into place, and download a JPG of exactly the right size in centimetres and KB. It runs in your browser, so your photo is never uploaded.',
    features: [
      [
        'Exact size in cm',
        'Photo 3.6 × 5 cm and signature 7.5 × 2.5 cm are ready to use, or type any width and height in centimetres or pixels.',
      ],
      [
        'File size in KB',
        'Set the smallest and largest file size (10–15 KB by default) and the JPG lands in that range at the best quality that fits.',
      ],
      [
        'Clean signature',
        'A scanned or photographed signature is found on the paper and fitted in the frame. The paper turns white and the ink darker, blue or black.',
      ],
      [
        'Move and zoom',
        'Drag your face into the middle and zoom in or out, and see the result straight away.',
      ],
      [
        'Prints at the right size',
        'The DPI is written into the JPG, so it shows and prints as exactly 3.6 × 5 cm. No need to rescan with other scanner settings.',
      ],
      [
        'Phone friendly',
        'Take a photo of your signature with your phone camera, crop it and download the JPG on the same phone.',
      ],
    ],
    steps: [
      'Choose Photo or Signature (or your own size).',
      'Pick the picture and drag it into place.',
      'Download the JPG and upload it to the form.',
    ],
    faq: [
      [
        'How do I make my photo 3.6 cm × 5 cm and under 15 KB?',
        'Open the tool, choose Photo, pick your picture and move it into place. The JPG is 3.6 cm wide and 5 cm tall and between 10 and 15 KB, ready to download.',
      ],
      [
        'How do I resize my signature to 7.5 cm × 2.5 cm?',
        'Sign in black or blue on white paper, take a photo or scan it, then choose Signature. The signature is fitted into 7.5 × 2.5 cm, the paper turns white, and the JPG is 10–15 KB.',
      ],
      [
        'Can I use another size or KB limit?',
        'Yes. Type any width and height in cm or pixels, and the smallest and largest KB the form allows.',
      ],
      [
        'Is my photo uploaded anywhere?',
        'No. Everything happens in your browser, and the photo never leaves your phone or computer.',
      ],
      [
        'ફોટો 3.6 × 5 સે.મી. અને 15 KB થી ઓછો કેવી રીતે બનાવવો?',
        'Photo પસંદ કરો, તમારો ફોટો ઉમેરો અને Download JPG દબાવો. ફોટો 3.6 સે.મી. પહોળો, 5 સે.મી. ઊંચો અને 10 થી 15 KB નો બને છે.',
      ],
      [
        'સહી 7.5 × 2.5 સે.મી. ની કેવી રીતે બનાવવી?',
        'સફેદ કાગળ પર કાળી અથવા બ્લ્યુ પેનથી સહી કરો, ફોટો પાડો અને Signature પસંદ કરો. સહી 7.5 × 2.5 સે.મી. માં ગોઠવાઈ જાય છે અને કાગળ સફેદ થાય છે.',
      ],
    ],
  },
  {
    slug: 'passport-photo-maker',
    /** Where the page's buttons go (the editor opens that tool). */
    cta: '/?open=passport',
    title: 'Free Passport Photo Maker – 35 × 45 mm, 2 × 2 inch, White Background | Koma Kit',
    description:
      'Make a passport or visa photo from any photo: India, USA, UK, Europe, Canada and China sizes, head placed to the rules, white or blue background, and a 4 × 6 print sheet. Free, no upload.',
    h1: 'Free passport photo maker',
    lead: 'Turn a photo from your phone into a passport, visa or ID photo. Pick the country size, and your face is placed so the head is the right size. Make the background plain white or light blue, then download the photo for online forms or a sheet of copies to print.',
    features: [
      [
        'Country sizes',
        '35 × 45 mm (India, UK, Europe, Australia), 2 × 2 inch (USA, India visa), 50 × 70 mm (Canada), 33 × 48 mm (China) and 25 × 35 mm (PAN card, ID cards).',
      ],
      [
        'Face placed for you',
        'Your face is found and centred, with the head the size the rules ask for. A guide shows where the top of the head and the chin go.',
      ],
      [
        'White or blue background',
        'The background is removed on your device and replaced with white, off-white, light blue or light grey.',
      ],
      [
        'Print sheet',
        'Download a 4 × 6 inch photo print or an A4 page full of copies with cut lines. Print it at actual size.',
      ],
      [
        'File size for online forms',
        'Need the photo under 50 KB or between 20 and 50 KB? Set the limit and the JPG lands in it.',
      ],
      ['Private', 'Everything happens in your browser. Your photo is never uploaded.'],
    ],
    steps: [
      'Pick the country size.',
      'Choose a photo of your face and let it be placed (or drag it).',
      'Make the background plain and download the photo or the print sheet.',
    ],
    faq: [
      [
        'What size is an Indian passport photo?',
        '35 mm wide and 45 mm tall, with a white background and the face taking up most of the photo. Choose 35 × 45 mm.',
      ],
      [
        'What size is a US passport photo?',
        '2 × 2 inches (51 × 51 mm), with the head between 1 and 1 3/8 inches tall. Choose 2 × 2 in.',
      ],
      [
        'How do I print passport photos at home or a shop?',
        'Download the 4 × 6 print sheet and print it as a normal 4 × 6 photo, or download the A4 page and print at 100% (actual size). Then cut along the lines.',
      ],
      [
        'Can I change the background to white?',
        'Yes. Tap Make the background plain. The first time, the background remover is downloaded once and kept on your device.',
      ],
      [
        'Is the passport photo maker free?',
        'Yes, free with no sign-up and no watermark, on phones and computers.',
      ],
    ],
  },
  {
    slug: 'compress-image',
    /** Where the page's buttons go (the editor opens that tool). */
    cta: '/?open=compress',
    title: 'Compress Image to 20 KB, 50 KB, 100 KB or Any Size – Free | Koma Kit',
    description:
      'Reduce photo size in KB without uploading: compress JPG, PNG and WebP pictures to 20 KB, 50 KB, 100 KB, 200 KB or any size you type. Many pictures at once, free, on your device.',
    h1: 'Compress images to any size in KB',
    lead: 'Make a photo smaller than 20 KB, 50 KB, 100 KB or any size a website asks for. Add one picture or many, pick the size, and each one is saved at the best quality that fits. It all happens on your device, so nothing is uploaded.',
    features: [
      [
        'Pick the size in KB',
        '20 KB, 50 KB, 100 KB, 200 KB, 500 KB or 1 MB, or type your own, like 30 KB.',
      ],
      [
        'Best quality that fits',
        'Each picture gets the highest quality under your size. Only if that isn’t enough is it made smaller in pixels too.',
      ],
      ['Many pictures at once', 'Add a whole set of photos and download them all.'],
      ['JPG or WebP', 'Save as JPG for everywhere, or WebP for even smaller files.'],
      ['Resize too', 'Limit the longest side to 2048, 1280 or 800 pixels for quick sharing.'],
      [
        'Nothing uploaded',
        'Your pictures are compressed in your browser and never leave your device.',
      ],
    ],
    steps: [
      'Choose the pictures.',
      'Pick the size in KB (and JPG or WebP).',
      'Download the smaller pictures.',
    ],
    faq: [
      [
        'How do I compress a photo to 20 KB or 50 KB?',
        'Open the tool, choose the photo and tap 20 KB or 50 KB. The new size shows next to the photo, ready to download.',
      ],
      [
        'Will the picture lose quality?',
        'A little, as with any compression, but the tool keeps the best quality that fits your size and only shrinks the pixels when it has to.',
      ],
      [
        'Can I compress PNG images?',
        'Yes. PNG, JPG and WebP pictures can all be compressed. They are saved as JPG or WebP, which are much smaller.',
      ],
      [
        'Is there a limit on how many pictures?',
        'No fixed limit. Very many large photos take longer on older phones.',
      ],
      ['Are my pictures uploaded?', 'No. Everything happens in your browser.'],
    ],
  },
  {
    slug: 'tier-list-maker',
    /** Where the page's buttons go (the editor opens that tool). */
    cta: '/?open=tier',
    title: 'Free Anime Tier List Maker – AniList Search, No Sign-Up | Koma Kit',
    description:
      'Make anime, manga and character tier lists for free. Search AniList for covers or use your own pictures, drag them into S, A, B rows and download in HD. No sign-up, no watermark.',
    h1: 'Free anime tier list maker',
    lead: 'Rank anime, manga, characters or anything else in S, A, B, C rows. Find covers and characters on AniList or add your own pictures, drag them into place, and download a sharp tier list to post.',
    features: [
      [
        'Search AniList',
        'Find anime, manga and characters by name and add their pictures in one tap.',
      ],
      ['Your own pictures', 'Upload any pictures to rank games, foods, songs or anything else.'],
      ['Quick start', 'Add a whole season’s top 20 anime at once, then rank them.'],
      ['Drag to rank', 'Drag pictures between rows, on a phone or a computer.'],
      [
        'Make it yours',
        'Ready-made rows, your own labels and row colors, a title, fonts, square or tall pictures, and names on pictures.',
      ],
      [
        'Download or keep editing',
        'Save as PNG or JPG, or add the tier list to a design. It stays in your browser between visits.',
      ],
    ],
    steps: [
      'Open the tier list maker.',
      'Search AniList or add your own pictures.',
      'Drag them into rows and download.',
    ],
    faq: [
      [
        'Is my tier list saved?',
        'Yes. It is kept in this browser on your device, so it is still there when you come back.',
      ],
      [
        'Can I make a character tier list?',
        'Yes. Switch the search to Characters to find them on AniList.',
      ],
    ],
  },
  {
    slug: 'chart-maker',
    /** Where the page's buttons go (the editor opens that tool). */
    cta: '/?open=graph',
    title: 'Free Bar Chart, Line Chart & Pie Chart Maker – No Sign-Up | Koma Kit',
    description:
      'Make a bar chart, line chart, pie chart or donut chart from your numbers: box office collections, YouTube views, poll results. Paste from a spreadsheet, download a sharp PNG to post. Free, no sign-up.',
    h1: 'Free bar, line and pie chart maker',
    lead: 'Turn numbers into a chart you can post: box office collections in crore, views per episode, poll votes or anything else. Type or paste your numbers, pick bars, columns, a line, a pie or a donut, and download a sharp picture.',
    features: [
      [
        'Five kinds of chart',
        'Horizontal bars for rankings, columns, a line over time, a pie, or a donut with the total in the middle.',
      ],
      [
        'Numbers the way you write them',
        'Type 1,234, 1.2M, 850K, 80 L or 1.5 Cr. Show them as 1,234,567, as 1.2M, or in lakh and crore, with ₹, $ or % added.',
      ],
      [
        'Paste or import',
        'Copy cells from a spreadsheet, open a CSV or Excel file, or paste a Google Sheets link and refresh it whenever the sheet changes. Or type a name and a number on each line.',
      ],
      [
        'Compare side by side',
        'Up to four number columns, like two movies day by day, as grouped bars or several lines.',
      ],
      [
        'Made to post',
        'Square, tall 4:5 or wide 16:9, dark or light, colors that stay apart for color-blind readers, a title, a note and a source line.',
      ],
      [
        'Day-to-day change and totals',
        'Show ▲ 23% or ▼ 9.6% from one day to the next, a total like ₹252 Cr under the title, or add daily numbers up into a running total.',
      ],
      [
        'Posters and highlights',
        'Put a poster or a face by each bar (search AniList or upload your own), and highlight one bar with a short note while the rest turn gray.',
      ],
      [
        'Ready-made starters',
        'Start from day-wise box office, views per episode, poll results, a top ranking, a top 10 table, a head-to-head, a bar chart race, a progress ring or a milestone counter, and keep as many charts as you like in this browser. Save your colors, font and background as your style and put them on any chart in one tap.',
      ],
      [
        'Stacked and compared',
        'Stack India and Overseas into one worldwide bar, or put last week behind this week to compare. Undo any change.',
      ],
      [
        'Target lines and counters',
        'Draw a dashed line at a record or a club, like ₹100 Cr. Or make one big number count up to a milestone, with its poster, or a ring that fills up toward it.',
      ],
      [
        'Hit or flop, and calendars',
        'Place films by budget and collection with a break-even line and a Flop, Average, Hit or Blockbuster verdict on each. Or show a month of daily numbers as a calendar with the best day ringed.',
      ],
      [
        'Bring your numbers in',
        'Paste a table copied from any web page and pick the columns to chart, with long day names cut to "Day 1". Or paste a Wikipedia link and pick one of its tables. Save a chart as a file to open on another device.',
      ],
      [
        'Ready to post',
        'One tap pins notes like "Best day" and "Crossed ₹250 Cr". Copy a caption written from your numbers, with your hashtags. Play several charts one after another in one video.',
      ],
      [
        'Rank charts, world maps and countdowns',
        'Show places week by week as crossing lines, overseas collections on a world map shaded by country, or the days left to a release with the poster, flipping down like an airport board.',
      ],
      [
        'Looks and alt text',
        'Dark, light, gold, neon or paper, each with colors checked for color-blind readers. Counters roll like an odometer or flip on cards. Copy alt text that describes the chart for screen readers, and get a hint when another chart type fits your numbers better.',
      ],
      [
        'Score cards and share blocks',
        'Make a review card with a poster, an overall score and each score as a bar or stars. Show each film’s share of a month as blocks sized by its number. One tap colors every bar, line or block from its poster.',
      ],
      [
        'Top 10 tables and head to head',
        'A ranked list with posters and ▲2 or NEW place changes from last week, or two films facing each other day by day. Pin short notes like "Holiday" above any day.',
      ],
      [
        'Download or keep editing',
        'Save as PNG or JPG up to 2048 pixels wide, as a transparent PNG to put over a video, or add the chart to a design.',
      ],
      [
        'Animated MP4 and GIF',
        'Download any chart as a video of it growing in: bars rise, lines draw, pies sweep round and the numbers count up. Grow all at once or one day after another, add an intro card and a caption for each day, tick and ding sound effects and your own music, with a blurred poster behind the chart, in 9:16 for Reels and Shorts. Or save a GIF. Numbers over time can also become a bar chart race or a line race.',
      ],
    ],
    steps: [
      'Open the chart maker.',
      'Type or paste names and numbers.',
      'Pick a chart type and download.',
    ],
    faq: [
      [
        'Can I make a chart for Instagram Reels or YouTube Shorts?',
        'Yes. Under Look, pick Story (9:16): the video is 1080 × 1920 with room at the top and bottom for the app’s buttons.',
      ],
      [
        'How do I make a box office collection chart?',
        'Type each movie and its collection, tap ₹ Cr under Numbers, and choose Bars with High → low order. Numbers like 500 or 500 Cr are both read as ₹500 Cr.',
      ],
      [
        'Can I download the chart as a video?',
        'Yes. In Download, choose Video: the chart grows in over 1, 2 or 3.5 seconds and then stays on screen, as an MP4 at 1080p or 720p with music if you add a song, or as a GIF.',
      ],
      [
        'How do I show the change from day to day?',
        'Turn on "Change from the one before" under Numbers. Each column gets ▲ or ▼ and the percentage from the day before; "Total under the title" adds up every day.',
      ],
      [
        'Can I make a pie chart of poll results?',
        'Yes. Choose Pie or Donut. Each slice shows its share, and the legend lists every name with its number and percentage.',
      ],
      [
        'Is my chart saved?',
        'Yes. Every chart you make is kept in this browser on your device; pick one from Your charts, or start a new one.',
      ],
    ],
  },
  {
    slug: 'bar-chart-race-maker',
    /** Where the page's buttons go (the editor opens that tool). */
    cta: '/?open=race',
    title: 'Free Bar Chart Race Maker – MP4 Video, No Sign-Up | Koma Kit',
    description:
      'Make a bar chart race video for free: box office day by day, YouTube subscribers by year, anything that grows. Paste a table, watch the bars overtake, download an MP4. No sign-up, no watermark.',
    h1: 'Free bar chart race video maker',
    lead: 'Paste a table of numbers over time and watch the bars overtake each other: box office collections day by day, subscribers year by year, votes as they come in. Download it as an MP4 to post on X, Instagram or YouTube Shorts.',
    features: [
      [
        'Paste a table',
        'Names down the side, moments across the top (Day 1, Day 2… or 2019, 2020…), straight from Google Sheets or Excel. One button swaps rows and columns.',
      ],
      [
        'Smooth overtakes',
        'Bars slide into their new place as they pass each other, and the scale follows the leader.',
      ],
      [
        'Up to 60 moments, 40 bars',
        'Show the top 5, 8, 10, 12 or 15, from half a second to 2.5 seconds for each moment.',
      ],
      [
        'Numbers the way you write them',
        'Type 1.2M, 850K, 80 L or 1.5 Cr, and show ₹, $, % or crore and lakh.',
      ],
      [
        'Posters on the bars',
        'Each bar can carry a poster or a face that rides along at its tip: search AniList or upload your own.',
      ],
      [
        'Daily or running totals',
        'Paste the total so far, or paste each day’s number and turn on "Add up as it goes".',
      ],
      [
        'Made to post',
        'Square, tall 4:5 or wide 16:9 (1920 × 1080), dark or light, with a title, a note and a source line. Highlight one bar to gray out the rest.',
      ],
      [
        'MP4 or GIF made on your device',
        'The video is made in your browser at 1080p or 720p, with your own music if you add a song, or as a GIF. Nothing is uploaded.',
      ],
    ],
    steps: [
      'Open the bar chart race maker.',
      'Paste your table, or try the example.',
      'Press play, then download the MP4.',
    ],
    faq: [
      [
        'How should my data look?',
        'One row per bar (a movie, a channel, a country) and one column per moment. A first row like "Movie, Day 1, Day 2, Day 3" names the moments. A blank keeps the number before it.',
      ],
      [
        'How long is the video?',
        'Each moment takes the time you choose (1 second by default), plus a short pause at the end. Ten moments at 1 second make about a 12-second video.',
      ],
      [
        'Can I add music?',
        'Yes. Under Download, tap Add music and pick an MP3 or M4A: choose where the song starts, listen, and it fades out at the end of the MP4.',
      ],
      [
        'Which browsers can make the video?',
        'Recent Chrome and Edge, on Android phones and on computers. A browser that can’t make MP4 videos says so, so you know to switch.',
      ],
    ],
  },
  {
    slug: 'anime-season-chart',
    /** Where the page's buttons go (the editor opens that tool). */
    cta: '/?open=chart',
    title: 'Anime Season Chart Maker – Airing Schedule by Weekday | Koma Kit',
    description:
      'Make an anime season chart from AniList in seconds: every show of the season by weekday or as a grid, with covers, studios and air times. Free, no sign-up, download in HD.',
    h1: 'Anime season chart maker',
    lead: 'Pick a season and year and get a chart of its anime with covers from AniList, laid out by the weekday they air or as a grid. Change the look, then download it or put it into a poster.',
    features: [
      ['Any season', 'Winter, spring, summer or fall of any year, straight from AniList.'],
      ['By weekday or grid', 'Show what airs each day of the week, or every cover in a grid.'],
      ['Your time zone', 'Air days in Japan time or in your own time.'],
      [
        'Choose the shows',
        'TV, movies, web (ONA), specials and shorts, sorted by popularity, start date or A–Z.',
      ],
      [
        'Titles your way',
        'Romaji, English or Japanese titles, with the studio under each if you like.',
      ],
      [
        'Your look',
        'Heading, fonts, colors and covers per row. Download as PNG or JPG, or add it to a design.',
      ],
    ],
    steps: [
      'Open the season chart.',
      'Pick the season, year and kinds of show.',
      'Choose the layout and colors, then download.',
    ],
    faq: [
      [
        'Where does the list of shows come from?',
        'From AniList, the anime database, so new and upcoming seasons are there as soon as AniList has them.',
      ],
    ],
  },
  {
    slug: 'video-to-image',
    /** Where the page's buttons go (the editor opens that tool). */
    cta: '/?open=frames',
    title: 'Video to Image – Grab Exact Frames from a Video, Free | Koma Kit',
    description:
      'Save exact frames from a video as pictures. Step one frame at a time, grab as many as you want and save or share them. Free, runs in your browser, no uploads.',
    h1: 'Video to image: grab frames from a video',
    lead: 'Find the perfect moment in a clip or an episode and save it as a picture. Step through the video one frame at a time, grab every frame you like, then save them or drop them straight into a collage.',
    features: [
      [
        'Frame by frame',
        'Step forward or back one frame, or one second, to land on the exact moment.',
      ],
      ['Grab many', 'Collect several frames as you go, then save them all at once.'],
      ['Save or share', 'Save the frames as JPG pictures or share them from your phone.'],
      [
        'Straight into a design',
        'Fill the empty boxes of a collage or poster with the frames you grabbed.',
      ],
      ['Private', 'The video is played on your device. Nothing is uploaded.'],
      ['Works with MP4 and WebM', 'Open the videos you already have, on a phone or a computer.'],
    ],
    steps: [
      'Open the frame grabber and choose a video.',
      'Step to the moment you want and grab it.',
      'Save, share or put the frames into a design.',
    ],
    faq: [
      ['Are the frames full quality?', 'Yes. Each frame is saved at the size of the video itself.'],
    ],
  },
  {
    slug: 'flipbook-maker',
    /** Where the page's buttons go (the editor opens that tool). */
    cta: '/?open=flipbook',
    title: 'Free Flipbook Maker – Turn a Video or Drawings into a Flipbook | Koma Kit',
    description:
      'Make a flipbook animation online for free: each frame of a video or each of your drawings goes on a page, and the pages flip in 3D. Download as MP4 or GIF. No sign-up, no uploads.',
    h1: 'Free flipbook maker',
    lead: 'Put every frame of a clip, or each of your drawings, on its own page of a little book, then watch the pages flip so the picture moves, just like a paper flipbook. Download it as a video or a GIF to post.',
    features: [
      [
        'From a video',
        'Pick part of a clip or an episode and it is cut into pages for you, 6 to 24 per second.',
      ],
      ['From your drawings', 'Add your own pictures or hand-drawn frames and put them in order.'],
      [
        'Real page turns',
        'Each page curls up from its edge, turns over the spine and lands on the pile, with light and shadow.',
      ],
      [
        'Your book',
        'White or cream paper, page numbers, the desk color and the speed of flipping.',
      ],
      ['Any shape', 'Fit the book, or make it 9:16 for Reels and TikTok, square, or 16:9.'],
      ['MP4 or GIF', 'Download a 1080p or 720p MP4, or a looping GIF.'],
    ],
    steps: [
      'Open the flipbook maker.',
      'Choose part of a video, or add your pictures.',
      'Pick the look and speed, then download.',
    ],
    faq: [
      [
        'How many pages can a flipbook have?',
        'Up to 1,200 pages: a whole minute of video at 15 or 20 pages per second.',
      ],
      [
        'Are my videos uploaded?',
        'No. The video is cut into pages and the flipbook is made on your own device.',
      ],
    ],
  },
];

const esc = (s) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const LOGO = `<svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true"><rect x="3" y="3" width="26" height="12" rx="3" fill="#f43f5e"/><rect x="3" y="17" width="12" height="12" rx="3" fill="#f5f5f5"/><rect x="17" y="17" width="12" height="12" rx="3" fill="#fb7185"/></svg>`;

function renderPage(page) {
  const url = `${SITE}/${page.slug}/`;
  const faq = [...page.faq, ...COMMON_FAQ];
  const jsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: 'Koma Kit',
      url: `${SITE}/`,
      applicationCategory: 'MultimediaApplication',
      applicationSubCategory: 'Photo editor',
      operatingSystem: 'Any (web browser)',
      browserRequirements: 'Requires a modern web browser',
      isAccessibleForFree: true,
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      description: page.description,
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: faq.map(([q, a]) => ({
        '@type': 'Question',
        name: q,
        acceptedAnswer: { '@type': 'Answer', text: a },
      })),
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Koma Kit', item: `${SITE}/` },
        { '@type': 'ListItem', position: 2, name: page.h1, item: url },
      ],
    },
  ];
  const related = PAGES.filter((p) => p.slug !== page.slug);

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${esc(page.title)}</title>
<meta name="description" content="${esc(page.description)}" />
<link rel="canonical" href="${url}" />
<meta name="theme-color" content="#0a0a0a" />
<link rel="icon" type="image/svg+xml" href="/favicon.svg" />
<link rel="apple-touch-icon" href="/apple-touch-icon.png" />
<meta property="og:type" content="website" />
<meta property="og:site_name" content="Koma Kit" />
<meta property="og:title" content="${esc(page.title)}" />
<meta property="og:description" content="${esc(page.description)}" />
<meta property="og:url" content="${url}" />
<meta property="og:image" content="${SITE}/og-image.png" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="${esc(page.title)}" />
<meta name="twitter:description" content="${esc(page.description)}" />
<meta name="twitter:image" content="${SITE}/og-image.png" />
<link rel="stylesheet" href="/seo.css" />
<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
</head>
<body>
<header class="top">
  <a class="brand" href="/">${LOGO}<span>Koma Kit</span></a>
  <a class="btn small" href="${page.cta}">Open editor</a>
</header>
<main>
  <section class="hero">
    <h1>${esc(page.h1)}</h1>
    <p class="lead">${esc(page.lead)}</p>
    <a class="btn" href="${page.cta}">Start editing free</a>
    <ul class="badges"><li>100% free</li><li>No sign-up</li><li>No watermark</li><li>Photos stay on your device</li></ul>
  </section>
  <section>
    <h2>What you can do</h2>
    <div class="grid">
${page.features.map(([t, d]) => `      <div class="card"><h3>${esc(t)}</h3><p>${esc(d)}</p></div>`).join('\n')}
    </div>
  </section>
  <section>
    <h2>How it works</h2>
    <ol class="steps">
${page.steps.map((s) => `      <li>${esc(s)}</li>`).join('\n')}
    </ol>
    <a class="btn" href="${page.cta}">Open Koma Kit</a>
  </section>
  <section>
    <h2>Questions</h2>
${faq.map(([q, a]) => `    <details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('\n')}
  </section>
  <section>
    <h2>More free tools</h2>
    <ul class="links">
${related.map((p) => `      <li><a href="/${p.slug}/">${esc(p.h1)}</a></li>`).join('\n')}
    </ul>
  </section>
</main>
<footer>Koma Kit · Free photo and video editor, background remover, collage maker and GIF maker that runs in your browser.</footer>
</body>
</html>
`;
}

for (const page of PAGES) {
  const file = join(PUBLIC_DIR, page.slug, 'index.html');
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, renderPage(page));
}

const urls = [`${SITE}/`, ...PAGES.map((p) => `${SITE}/${p.slug}/`)];
writeFileSync(
  join(PUBLIC_DIR, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${u}</loc><lastmod>${TODAY}</lastmod></url>`).join('\n')}
</urlset>
`,
);

console.log(`Wrote ${PAGES.length} pages and sitemap.xml`);
