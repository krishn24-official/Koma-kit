# Koma Kit — Template Maker for Anime Posts

A free, frontend-only web app for making anime and pop-culture post templates (grids, comparisons, news banners and video edits) and downloading them for X or other social networks.

*Koma* (コマ) is Japanese for a manga panel.

Everything runs in your browser. Images and videos are never uploaded to a server.

## Features

### Layout
- **Starter templates:** one tap sets up a full design: *News banner* (1600×500 card with character art, anime/event logo slots, a NEW INFO badge, date, subtitle and watermark), *Group poster*, *Honeycomb*, *Bubbles*, *Polaroid scatter*, *Tier list*, *Episode preview*, *Character profile*, *Top 5 ranking* and *This week's anime*.
- **16 layout presets:** single, columns, rows, 2×2 up to 4×4, and mixed layouts such as 1-top-2-bottom or a big box with 3 small ones.
- **Best fit for your pictures:** the Layout tab suggests the three layouts that cut off the least of your pictures, given their shapes (wide, tall, square) and the canvas size, and shows how much of them is shown now. One tap switches to it, with each picture in the box that suits it best; Undo goes back.
- **Layers:** *Add layer* grows the layout in the natural direction (a new row under rows, a new column beside columns or grids). There are also *Add row*, *Add column*, *Remove box* and *Equal sizes*.
- **Resizable boxes:** drag the handles between boxes. Each divider moves on its own, so one box can be large and the others small.

### Pictures and videos in boxes
- Upload per box (tap or drag & drop) or many at once. Swap, replace or remove.
- Pan (drag) and zoom (wheel, pinch, slider or +/−), plus *Fit whole picture* and *Fill box*.
- **Remove backgrounds from several pictures at once:** *Remove backgrounds* in the Add tab (with two or more pictures), or the link in the Remove background dialog. Every picture in the design is listed and ticked; it goes through them one by one (*Stop* keeps what's done), shows each result, marks pictures where nothing was found, and *Apply* changes them all as one undo step.
- **Remove background** works on box pictures too (eraser button on the box's toolbar), the same as for pictures on the canvas below. The removed parts show the design's background through the box.
- **Remove object:** paint over text, a logo, a watermark or a person (in a box or on a picture on the canvas) and an AI model fills it with matching background. It runs on the device (a 28 MB download the first time, then kept in the browser; the picture is never uploaded). Paint again for leftovers, *Undo removal* steps back, and *Done* puts the cleaned picture in the design. Small things work best; big areas can come out smeared.
- **Center on the face** (smart crop): the face button on a box's toolbar moves its picture so the face is in view (in the middle, a little above centre), keeping the zoom; *Center every picture on its face* in the Add tab does every box at once (one undo step). Several faces are kept in view together. Uses a small anime face finder (12 MB download the first time, runs on the device). Turn on *Center new pictures on faces* in the Add tab and every picture you add is centered right away (it only runs once the face finder is on the device, and leaves pictures you've moved by hand alone).
- **Upscale:** makes a small or blurry picture (in a box or on the canvas) 2× or 4× larger and sharper with an AI model made for anime and drawn pictures, up to 4096 px on the longest side. A before/after close-up shows the difference (tap the picture to look at another spot). It runs on the device (a 2.5 MB download the first time; the picture is never uploaded), and transparent parts stay transparent.
- **Character in front of text** (the thumbnail look): the person button on a box's toolbar (or *Character in front* for a picture on the canvas) finds the character with the anime or photo cut-out model and keeps a cut-out copy exactly on top of the picture, above your texts, so the title shows behind the character. With no text yet, a title is added tucked behind the character's head. The copy follows the picture when it's moved, zoomed or its box is swapped, and can't be tapped (taps reach the picture and text under it). A text added later gets *Put behind the character*; *Stop keeping it in front* takes the copy away.
- **Blur background** ("portrait mode", in a box or on the canvas): keeps the character sharp and blurs everything behind it, with a *Blur* strength and an optional *Darken background*. Uses the same cut-out models as Remove background, anime or photo (downloaded once for both; runs on the device).
- **Line art:** turns a picture into a drawing: *Ink lines* (clean black outlines found along the picture's edges) or *Pencil* (a soft graphite sketch). Line width, how many lines / how dark, and *Color* (keep a wash of the picture's colors under the lines). The pen button on a box's toolbar, or *Line art* in a canvas picture's settings. Runs on the device with no download; Undo brings the original back.
- **Poster looks:** *Duotone* (the picture in two colors: six ready pairs or your own, with contrast), *Glitch* (red and blue pulled apart and sliced, with strength and *Shuffle the slices*) and *Pixel* (big pixels and fewer colors, like retro games). The blend button on a box's toolbar, or *Poster looks* in a canvas picture's settings. Runs on the device; Undo brings the original back.
- **Manga screentone:** turns a picture into black-and-white manga print: solid blacks keep the line art, light parts stay white paper, and the tones in between become dots or diagonal lines. Dot size, brightness and how much turns solid black can be set, with a live preview. Open it from the dotted button on a box's toolbar, or *Manga screentone* in a canvas picture's settings. Undo brings the original back.
- **Sticker outline** (Style tab for a box, or a picture's settings): a solid band in any color around the picture's own shape, so a cut-out character gets a die-cut sticker edge. Thickness and color; glow and shadow go around the outline. Works on any picture (an opaque one gets a rounded frame).
- **Box fade:** a color gradient over a box from the left, right, both sides, bottom or evenly, so text stays readable.
- **Picture colors** (boxes and pictures on the canvas, from the box's *Colors & effects* button): *Auto enhance* (looks at the picture and sets the sliders for it: stretches dull or dark tones, takes away a color cast judged from the gray parts, lifts dull colors and adds a little sharpness; black-and-white pictures stay black and white, and every slider can be tuned after); *Auto enhance every picture* does the same for every picture in the design at once, each with its own settings (one undo step), one-tap looks (Warm, Cool night, Vivid, Faded film, Dreamy, Manga B&W) and sliders for brightness, contrast, saturation, temperature, tint and fade, plus sharpness and blur. *Use these colors on every picture* copies the colors (not the blur or sharpness) to all pictures in one undo step. The editor shows them with CSS and an SVG color matrix, and the download does the same math on the pixels, so they match.

### Canvas
- **Sizes:** ratios (4:5, 1:1, 3:4, 2:3, 16:9, 9:16), platform presets (X post, X header, Instagram post and square, Story/Reels/TikTok, YouTube thumbnail, Pinterest pin) and custom width × height.
- **Drag to resize** with grips on the canvas edges. It snaps to common ratios.
- **Crop** the canvas to any area. Edges snap to picture edges, and everything inside stays in place.
- **Fit to pictures** picks the canvas height so every picture fills its box.
- **Backgrounds:** solid color, gradient (presets or custom, any angle) or a picture with blur and darken.
- Gap, outer border and corner radius.
- **My style kit** (Style tab): save your own font, text and outline colors, an accent color and your handle once (kept in this browser). *Use my kit on this design* restyles every text and badge in one undo step; *Add my handle* puts your handle in the bottom-right corner; new texts and badges start in your kit's look; *Save this text's style* fills the kit from a text you like.
- **Finish** (Style tab): a vignette and film grain over the whole design, in the download and in videos too.

### Elements (on top of the canvas)
- **Text:** anime-style and display fonts (Bangers, Anton, Luckiest Guy, Bungee and more) and Japanese fonts (Noto Sans JP, Dela Gothic One, Reggae One, Potta One and more), left/center/right alignment, letter spacing, outline, shadow, a **gradient fill** and a colored **box behind the text**.
- **Quick looks:** a text's settings start with one-tap looks (Manga title, Meme, Sunset, Subtitle, Highlight, Sticker, Marker, Retro, Elegant, Action, Cute, Brush, and *My kit* if you have a style kit). Each sets the font, colors, outline, shadow, box and gradient together, keeping the words, size, curve and place; everything can be tuned after.
- **Text animation:** a text's *Animation* settings make its letters move in videos and GIFs: *Appear* as Typewriter, Word by word, Letters pop or Letters drop, and *While shown* Wave, Bounce, Shake or Pulse, with a speed. It starts when the text appears on the timeline and gives the design a timeline long enough to see it. The preview plays it (press play, or it plays when picked); at the start of the timeline and in picture downloads the text shows finished. Works with curves, outlines, gradients and the box behind.
- **Curved text:** the *Curve* slider in a text's settings bends it along an arc, from *Smile* (curving down) through *Straight* to *Arch* (curving up), up to a full circle. Works with outline, shadow, gradient, the box behind and letter spacing; several lines sit on circles around the same centre.
- **Logos and pictures:** upload any PNG/JPG (transparent PNGs work best). Templates include empty slots you tap to fill. **Crop** a logo to cut off unwanted edges. **Remove background:** *Auto* keeps the subject and removes everything else, with a cut-out model that runs on the device: pick *Anime* for drawn characters or *Photo* for people, pets and things (each about a 176–179 MB download the first time, then kept in the browser; the picture is never uploaded). Or tap the background color to make it transparent (only the tapped area or that color everywhere, with a tolerance slider); taps also clean up what Auto leaves.
- **Arrows and shapes:** arrow, line, box and circle, to point at or circle something. Color, thickness, dashed lines, rounded corners and an optional fill; rotate to aim. On a phone, thin lines have a finger-sized area to grab.
- **Manga bubbles and effects:** speech, thought and shout bubbles and caption boxes with text (drag the blue dot to point the tail), plus speed lines and focus lines. *Shuffle* gives the spikes and lines a new random shape.
- **Post cards:** a post on X as a card (name, check mark, handle, text with blue hashtags, mentions and links, a picture or clip, date, views, and replies/reposts/likes). Paste a post's link to import it (a clip or GIF comes with it, at most 720p), or type it in and upload your own picture or video. A clip plays in step with the timeline and goes into video downloads with its sound (switch it off or make it repeat). Light, dim or dark, with width, text size, corners and shadow. Put it over a picture, a gradient or a video for "post to Reels" clips. Shortcuts: paste a post link anywhere on the editor (`Ctrl+V`), tap *Paste link* after copying one in X, or share a post from the X app to the installed Koma Kit.
- **Instagram and TikTok styles:** a post card's *Style* can be *X*, *Instagram* (picture or clip from edge to edge, the buttons with their counts, the caption after the name) or *TikTok* (a tall video with the name, caption and buttons over it; a wide clip is shown whole on black). Add your own saved video or picture and type in the rest; only posts on X can be imported from a link.
- **Chats:** *Chat* (next to *Post card*) makes a made-up chat that looks like WhatsApp, Instagram, X or a phone's messages, light or dark. Set the name, picture, status and day, and add, reorder or delete messages from either side, each with its own time; blue ticks or "Seen" can be switched off. *Messages pop up one by one* makes it a video: messages appear a chosen time apart, with typing dots before each one from the other person.
- **Install as an app:** Chrome on Android (and desktop) can install Koma Kit to the home screen; the editor offers it once. The installed app appears in the phone's Share menu, so sharing a post from X opens it as a ready post card.
- **Share:** *Share* in the download dialog sends the picture or video straight to X, Instagram or any app. If a long video takes too long for the share sheet to open by itself, a "ready" box asks for one more tap.
- **Today in anime:** *Today in anime* in the Add tab lists birthdays and releases from the anime-ai server for **today, any of the next six days, the next 7 days or any date**, to plan posts ahead: character and voice actor birthdays, episodes and chapters that came out on that day in past years (plus anime, manga, movie and TV anniversaries for today), and *New out* (movies, series and anime starting or ending that day). Days are UTC dates; the free server can take up to a minute to wake. Pick one for a poster (the picture with a title such as *HAPPY BIRTHDAY*, *19 YEARS AGO TODAY* or *OUT TODAY*, its name and its date) or up to 12 for a grid: the layout that cuts the pictures least (an even grid when no ready layout has that many boxes), a name on each picture and a title on top. Picks can come from different days: each poster is dated for its own day, and a grid of several days says *THIS WEEK IN ANIME* with the dates. Texts use your style kit and stay editable; the canvas size and style stay; Undo brings the old design back. *One post each* makes a separate poster per pick instead: a bar above the canvas switches between them, the open one is a normal design with every tool (crop, cutout, upscale, looks, texts…), *All* downloads every post, and the set is kept in this browser until you close it. *Make small pictures sharper* (on unless turned off) first enlarges any picture under 1000 px 4× or 2× with the anime upscaler, on the device (AniList character pictures are only 230 px wide); the model (2.5 MB) is downloaded once, after asking.
- **Emoji:** *Emoji* in the Add tab picks from reactions, manga effects (💥 ✨ 💢 💦…), hearts, hands and things, or any pasted emoji. Each is added as a sharp picture in the phone's own emoji style, so it can be resized, turned and given a sticker outline, glow or shadow.
- **Badges:** pill or box labels such as "NEW INFO", outlined or filled.
- Every element can be dragged, resized with its corner dot, rotated, faded, reordered, duplicated and deleted.
- **Colors:** every color picker has an **eyedropper** (tap the design to take a color; works on phones too) and **my colors**, a saved palette kept in this browser for every design.
- **Colors from a picture:** a selected picture or box shows its main colors (vivid accents are kept even when small). Tap one to save it to My colors, save them all, or *Match my kit to this picture* to give your style kit an accent (and a dark outline, if the picture has one) that suits it.

### Video
- Videos can go in any box, next to images or other videos.
- **Timeline:** play, pause, scrub and step frame by frame. *Show new at…* schedules a picture or video to appear in a box at an exact moment (e.g. manga panels synced to an anime clip).
- **Trim** a video's start or end at the playhead.
- The original sound of a chosen video is used in the preview and the export.
- **Auto captions:** *Auto captions* (Add tab) listens to the design's sound (every clip's sound and the voice notes, not music) and writes short caption lines that show while they're said, the word being said lit up in a color you pick (and growing a little in the *Bold* and *Comic* looks). Looks: *Bold*, *Clean* (dark box), *Comic* and *One word*; 2, 3 or 5 words on a line; middle, lower or bottom. Changing the look, length or place restyles captions already made, and fixing a word in the subtitles list keeps its timing. Languages: found automatically, English, Hindi (in the Hindi font), or Hindi speech written in English. It runs OpenAI's Whisper on the device (transformers.js, in a worker, sound cut at pauses into 30-second pieces): *Quick* (Whisper base, about 77 MB) or *Better* (Whisper small, about 250 MB), downloaded once after asking, kept for offline use and removable under Storage on this device. Nothing is uploaded.
- **Remove silences:** *Remove silences* (Add tab) finds the pauses in what's said (every clip's sound and the voice notes, not music) longer than 0.3, 0.5 or 1 second, shows them in red on a bar with how much shorter the video gets, and cuts them all at once, like jump cuts. A little of each pause is kept next to the words so they don't sound clipped. Clips in boxes and voice notes are cut into pieces that play back to back, and everything after a cut moves up: pictures, timed texts and stickers, and captions with each word's time, so they stay in step. Repeating music keeps playing under the cuts. One Undo puts it all back. It runs on the device and needs no download.
- **Auto-reframe:** *Auto-reframe* (Add tab, search) turns a wide video into a tall Reel / Short that keeps the person in view: the design becomes 9:16 (optional) and each clip in a box moves in it to follow the main person, like a camera operator. A small people finder (YOLOS-tiny, about 10 MB, asked before the first download) looks at about two frames a second on the device; the camera holds still through small moves and single wrong frames, and eases to the person when they walk. With two people about as big, it stays with the same one. The zoom stays as set (pinch to zoom in more and it still follows); dragging the video places it by hand and stops following. *Stop following* puts every clip back where it was. The preview and the download move the same.
- **Hook text & progress bar:** *Hook & progress bar* (Add tab, search) puts a big line at the top of a video for its first 2, 3 or 5 seconds, the reason to keep watching ("Wait for the end…"), in capitals, broken into short lines and placed below the top bar of Reels and Shorts. Looks: *Bold* (outlined, pops in), *Yellow* and *Red* (in a box, stamps or slides in), *Comic* (lands with an impact). Adding it again replaces it. The progress bar runs along the top or bottom edge and fills from left to right as the video plays, over a see-through track; its color, track, thickness, length and round ends can be changed like any shape. Both are drawn the same in the preview and the download.
- **Thumbnail maker:** *Thumbnail maker* (Posts, side menu, search) makes a YouTube thumbnail (1280 × 720) or a Reels / Shorts cover (1080 × 1920) from one to three pictures (the design's own, or any) and a title, with an optional small tag ("NEW", "EP 12"). The person or character is cut out on the device (anime or photo model, asked before the first download) and stands big on the bottom edge with a white outline and a shadow, in front of the same picture blurred and darkened or tinted; the title goes beside it (16:9) or above it (9:16), huge and outlined, broken into short lines. Looks: *Yellow pop*, *Red alert*, *Neon* (glow around the cut-out) and *Clean*. Without the cut-out, the picture stays sharp with a dark fade behind the title. *Main and background* puts one picture in front of another, which is blurred only a little; *2 or 3 people* stands them side by side, with a short title between two of them (16:9) or the title above everyone. In these two, a picture that isn't cut out stands there whole. *Before and after* gives two whole pictures half the canvas each (side by side in 16:9, one above the other in 9:16), with a label on each ("Before" and "After", or your own), a line and an arrow between them, and the title along the bottom or over the line; it needs no download. Everything is an ordinary design: tap any part to change it; Undo brings the old design back.
- **Clip on a screen:** *Clip on a screen* (Add tab, *For videos*) plays a clip or picture on a TV, phone or monitor in the video behind it, like the "they're watching the new episode" edits. Drag its 4 corner dots onto the screen's corners and the clip is stretched onto them in perspective (*Keep shape* crops it to the screen, *Stretch* fills it), with an optional reflection and screen light around it. It plays from when the screen appears (set under Timing, so it goes away when the shot changes), with its own sound, and *Start the clip at* picks the point it starts from. When the shot changes to another angle, *Next shot* at the playhead ends this screen there and adds a copy that carries the clip on, ready for its new corners.
- **Device frame:** *Device frame* (next to *Clip on a screen*) puts a clip or picture inside a phone, a phone turned sideways, a TV, an old CRT TV (with scan lines and curved dark edges), a monitor, a laptop or a tablet, drawn by the app, in any body color. A tall clip starts in a phone and a wide one in a TV; switch device any time in its settings. It goes over any picture, video or background, and its corner dots tilt the whole device in perspective (*Make it flat* undoes that). Its clip plays and sounds like a clip on a screen, and an empty device downloads with its screen off.
- **Reaction GIF or clip:** *Reaction GIF or clip* (under *For videos*) adds a GIF, clip or picture of someone reacting, moved and resized like a picture and playing in the video download too (a GIF becomes a short repeating clip). *Circle* and *Rounded* show it as a face-cam with a border; *Cut out* keeps only the character: *Cut out the character* finds it in every frame (about 12 a second, at most 180 frames) with the anime or photo cut-out model on the device, once, and the result is saved with the design. Put it next to or in front of a TV, phone or device frame so it looks like it's watching your clip. Timing, sound, repeat and a shadow that follows the character's outline work as for screens.
- **Scene with a window:** *Scene with a window* (under *For videos*) takes a picture of someone watching (a room with a TV, a boy looking at the night sky…) and fills the canvas with it. Drag its 4 round dots onto the window, sky or TV and add the clip: it plays there in perspective. *Cut out the character* (in its settings) finds the character in the picture once, on the device, and keeps them in front of the clip; the window dots can still move. *Whole picture* puts the clip behind everything but the character. The scene moves and resizes as one, and the picture and video downloads draw it the same way.

### Carousels and multi-picture posts
- In the Size tab, *Carousel & multi-picture posts* turns the canvas into one wide design that downloads in pieces:
  - **Instagram:** 2 to 10 slides side by side, each 4:5 (1080 × 1350), 1:1 or 3:4. Let pictures and text run across the cuts and they join up as people swipe.
  - **X post:** 2, 3 or 4 pictures laid out the way X shows them in the timeline (2 side by side; 1 tall plus 2 stacked; a 2 × 2 grid), and in order when tapped.
- Dashed cuts and slide numbers show on the canvas (not in the download). *One box per slide* makes boxes that match the cuts. New text, stickers and cards are sized for one slide.
- *Download* gives the numbered slides at full size (or one wide picture); *Share* sends them all at once.

### One post per picture
- *One post per picture* in the Add tab turns the current design into a template: pick up to 30 pictures and each gets its own post, with the same layout, texts, badges and style. Your design stays as it is. *Download* saves them all; *Edit each* opens them as separate designs instead (a bar above the canvas switches between them), so each post can be finished with every tool before *All* downloads them.
- Choose the box the pictures go in, and one text that changes per post: a number in it counts up ("Day 1" → "Day 2"…), and each post's text can be edited.
- Tap a post to zoom or move its picture, or remove it; *Center on faces* centres every picture on its face (anime face finder).
- *Download N posts* makes every post at full size (PNG, or JPG if JPG is picked in Download), each with its own Save button, or shares them all at once.

### Frame grabber
- *Grab frames from a video* (Layout tab, or `?open=frames`) opens a clip or an episode over the editor. Videos already in the design are one tap away.
- Find the moment with the long bar, then drag the picture strip sideways to move slowly, or step one frame at a time (the video's real frame rate is read from the file). Keys: `,` and `.` step a frame, arrows jump 1 s (Shift: 10 s), `G` grabs, Space plays.
- Grabbed frames (full size, JPG) collect in a tray. *Add to design* puts them into the empty boxes in order; or save them, or share them straight to X (up to 4 pictures in a post).

### Season chart
- *Season anime chart* (Home, or `?open=chart`) loads a season's shows from AniList (free, no account) with their covers.
- **By weekday:** shows grouped by the day they air, in order, with the time on each cover, in Japan time or your own time zone. **Grid:** all shows ordered by popularity, start date or title, with the start date on each cover.
- Pick the season and year, which kinds of show (TV, web, shorts, movies, specials), top 20/30/50 or all, and untick shows to leave them out. Titles in English, romaji or Japanese.
- Heading, the line under it, heading font, covers per row, studio names, colors and ready-made themes. The look is remembered.
- Download as JPG or PNG up to 2048 px wide, share it, or use it in a design.

### Tier list
- *Tier list* (Home, or `?open=tier`) starts with rows S to D.
- Search AniList for shows, manga or characters and tap to add them, add this season's top 20 in one tap, or upload your own pictures. New pictures wait in the Unranked tray.
- Drag pictures into rows and reorder them. On a phone, hold a picture to drag it, or tap it and then tap a row.
- Rename, recolor, reorder, add or remove rows, or switch to S to F or Peak/Great/Good/Mid/Dropped. Tall or square pictures, pictures per row, names on pictures, label font and colors.
- Kept in this browser between visits. Download as JPG or PNG up to 2048 px wide, share it, or use it in a design.

### Manga page to video
- *Manga page to video* (Home, or `?open=manga`) takes manga pages as pictures or a PDF (up to 60 pages per PDF).
- The panels on each page are found automatically and numbered in reading order: right to left for manga, or left to right for comics. Any box can be fixed: drag it to move it, drag its corners to resize it, drag across the page to draw a new one, or delete it.
- **Video:** the camera shows the whole page, then glides to each panel and holds on it, with the rest of the page darkened. It can be 9:16 (Reels, TikTok), 4:5, 1:1 or 16:9, 1080p or 720p, with a chosen time per panel. Preview it, then download or share the MP4.
- **Panel pictures:** each panel saved as its own full-size JPG, in reading order, for an X post or a carousel. They can also go straight into the design's boxes.

### GIF maker
- *Make a GIF* (Home, `?open=gif`, or the clapperboard button on a video box) opens a clip or a whole episode on its own.
- Find the moment on the full-length bar, then set the start and end on the filmstrip by dragging its two handles (arrow keys nudge them by 0.1 s, Shift+arrow by 1 s) or with *Start here* / *End here*. The moment loops in the preview (Space plays/pauses). Up to 30 seconds.
- Add a meme-style caption at the top or bottom: any font, size, text and outline color.
- Only the frames the GIF needs are read from the video, so long episodes work too. No watermark. In a browser without a video decoder for the file (Firefox on Android has none), the frames are copied from the playing video instead: slower, but it works there too, as it does for a design downloaded as a GIF, a flipbook cut from a video, and the frame grabber's sheet of every frame.

### Photo mosaic

- *Photo mosaic* on the home screen builds one big picture out of many small ones: choose a main picture (crop it if you like) and add tile pictures; each tile goes where its colors match the main picture best. Drag and pinch to look closely; download as JPEG or PNG at a chosen tile size, share it, or put it in a design.
- **Auto fit:** one button picks the tiles across, brightness fit and color match for your pictures (the color match is set from how close the tiles already are, so it changes the tiles only as much as needed). Every setting can still be changed after.
- **Brightness fit:** makes tile pictures lighter or darker so the set covers the main picture's dark and light parts (tile pictures are often all mid-tones, which leaves the mosaic flat and grey). The tiles keep their own look; only their brightness is spread out.
- **Use every picture about equally:** each tile picture is used close to the same number of times, instead of the few closest ones filling most of the mosaic. A little less exact, but every picture shows.
- **Avoid repeats side by side** keeps the same picture from sitting next to itself.
- **Tiles on:** *Everywhere* (the whole picture is made of tiles), *Around* (the character stays sharp, as in the main picture, and the tiles fill the space around it) or *Character* (only the character is made of tiles; the background stays as it is). The character is found on the device with the cut-out model (*Anime* for drawn characters, *Photo* for people and also for busy, stylized artwork where the anime model takes too much); the model is downloaded once (about 176 MB), after asking. Cells the kept part covers get no tile, so every tile goes where it's seen. The found character is kept with the mosaic, so a reload doesn't find it again. **Draw** instead marks the part by hand: trace around it on the preview with a finger or the mouse (lifting closes the shape; draw more shapes to add, Undo takes the last one back, zoom in for a closer trace). Nothing is downloaded for that, and the shapes are kept with the mosaic too. **Fix with brush** touches up either one: the kept part is tinted on the preview, *Add* paints more of the picture in (what the finder missed), *Erase* takes parts out (what it took too much of, such as the sky), with a brush size and Undo. Each stroke rebuilds the mosaic; the fixes are kept with the mosaic and dropped when the character is found again. While drawing or brushing, the mosaic fits below the bar, two fingers move and pinch-zoom it, and the mouse wheel zooms.

### Download
- **Download** opens a dialog: PNG or JPG at 1×, 1.5×, 2× or the exact platform size, or, when there is a timeline, **MP4** (H.264) or **WebM** (VP9) at 30 fps in 720p or 1080p, or an animated **GIF** (360p to 720p, 10 to 25 fps, no sound; the dialog shows about how big the file will be, and *Keep under 15 MB* lowers the speed or size just enough to fit X's limit). Videos and GIFs can cover the whole timeline or just a part (*From*/*To*, or set from the playhead). You can also set the file name, copy to the clipboard or share (on phones).
- Videos are encoded on the device with WebCodecs, frame by frame, so pictures change exactly on time. GIFs use a small built-in encoder that only stores the pixels that changed from one frame to the next, which keeps them small.

### General
- Works on phones (bottom tabs) and on tablets and desktops (sidebar). Touch, pinch, mouse and trackpad all work.
- **Undo and redo** (header buttons, or `Ctrl+Z` and `Ctrl+Shift+Z` / `Ctrl+Y`) for any change to the design, including *Reset*. A drag or a slider move counts as one step.
- **Autosave:** the open design (with its pictures, videos and voice note) is kept in this browser and comes back after a reload or when a phone closes the tab.
- Keyboard: `Space` plays or pauses, `Delete` removes the selection, `Esc` clears the selection or cancels a crop, `Ctrl+Z` undoes and `Ctrl+Shift+Z` or `Ctrl+Y` redoes (`⌘` on a Mac).

## Getting started

Requires Node.js 20 or newer.

```bash
npm install
npm run dev       # start the dev server (http://localhost:5173)
npm run build     # type-check + production build into dist/
npm run preview   # preview the production build
npm run lint
```

To try it on a phone on the same Wi-Fi, run `npm run dev -- --host` and open the "Network" address it prints.

## Deploying

`dist/` is a static site. On Vercel, import the repo: Vercel detects Vite, uses `npm run build` as the build command and serves `dist`. No configuration file is needed.

## Branches

- `dev`: active development. All changes are committed here first.
- `main`: release branch. `dev` is merged into `main` through a pull request when a version is ready.

## Tech

React 18 · TypeScript (strict) · Vite · Tailwind CSS v4 · Zustand · @use-gesture/react · lucide-react · Mediabunny (MP4 encoding, loaded only when exporting video) · pdf.js (loaded only when a PDF is opened)

## Project structure

```
api/
└── post.ts                   # Vercel function: reads a public post on X for the post card
src/
├── App.tsx                   # app shell
├── main.tsx
├── types/                    # shared TypeScript types
├── constants/                # layouts, canvas sizes, fonts, elements, templates, defaults
├── store/
│   ├── useEditorStore.ts     # the design: layout, media, elements, style + actions (Zustand)
│   ├── useHistoryStore.ts    # undo/redo, and freeing picture URLs no step uses
│   ├── autosave.ts           # keeps the open design in IndexedDB and restores it
│   ├── usePlaybackStore.ts   # timeline clock (play/pause/seek)
│   ├── useUiStore.ts         # UI state: active panel, crop, dialogs, toasts
│   ├── useStyleKitStore.ts   # My style kit (font, colors, handle), kept in this browser
│   └── selectors.ts          # derived-state hooks and the export snapshot
├── hooks/                    # gestures, uploads, crop, fit, export, playback, shortcuts
├── utils/
│   ├── layoutTree.ts         # layout tree: add/remove boxes, dividers, resolve to rects
│   ├── layoutMath.ts         # fractional rects → pixel rects with gaps
│   ├── imageTransform.ts     # cover/contain, zoom bounds, pan clamping
│   ├── renderToCanvas.ts     # draws a frame (shared by image and video export)
│   ├── drawElements.ts       # draws text, logos and badges
│   ├── background.ts         # backgrounds and box fades
│   ├── finish.ts             # vignette and grain over the whole design
│   ├── shapes.ts             # arrows, lines, boxes and circles (paths for screen and download)
│   ├── cropCanvas.ts         # canvas crop that keeps content in place
│   ├── timeline.ts           # which item shows when, trim math
│   ├── videoExport.ts        # MP4 encoder (lazy-loaded)
│   ├── panelDetect.ts        # finds manga panels and their reading order
│   ├── mangaVideo.ts         # manga camera moves, MP4 and panel pictures
│   ├── pdfPages.ts           # PDF pages as pictures (pdf.js, lazy-loaded)
│   ├── tierList.ts           # tier list drawing
│   ├── autoCutout.ts         # on-device cut-out models, anime and photo (lazy-loaded)
│   └── …
├── components/
│   ├── ui/                   # reusable primitives (Button, Slider, ColorPicker, …)
│   ├── editor/               # canvas, boxes, elements, crop frames, toolbar
│   ├── home/                 # Home screen: continue, new design, the tools
│   ├── timeline/             # playback bar and tracks
│   ├── panels/               # Add / Layout / Size / Style / Templates tabs + registry
│   ├── download/             # download dialog and options
│   └── layout/               # Header, Sidebar, MobilePanel
└── styles/index.css
```

## How it works

- **Layouts are trees.** Each split divides its area between its children by `sizes`, and each leaf is one box (`utils/layoutTree.ts`). Every divider resizes on its own, which is what lets one box grow without moving unrelated boxes. Presets are defined in `src/constants/layouts.ts`.
- **Design units.** Every canvas is 1080 units wide. Gaps, font sizes, logo widths and blur are stored in these units. The preview multiplies them by the on-screen scale, and the export by the export scale, so the preview and the download match.
- **Image transforms** are stored relative to the box (`scale` relative to "cover", offsets as a fraction of the box size). They keep working after the layout, canvas size or gap changes.
- **Export** draws everything onto an HTML canvas with the same math as the preview (`utils/renderToCanvas.ts`). It does not screenshot the page, so the output is sharp and correctly placed.
- **Timeline.** Each box holds a list of items sorted by start time and shows the latest one that has started (`utils/timeline.ts`). In the preview, the video providing the sound is the playback clock, so pictures stay in sync with the audio.
- **Object removal** (`utils/inpaint.ts`) runs [MI-GAN](https://github.com/Picsart-AI-Research/MI-GAN) (Picsart AI Research, MIT) as its ONNX pipeline export ([andraniksargsyan/migan](https://huggingface.co/andraniksargsyan/migan)), which takes the whole picture and a mask and crops and resizes by itself. The model works on a copy at most 1600 px on its longest side; only the painted area (slightly widened, with a soft edge) is copied back onto the full-size picture, so the rest stays sharp and keeps its transparency. WebGPU when the browser has it (falling back to WebAssembly if the GPU can't run it).
- **Face finder** (`utils/faceDetect.ts`, `utils/faceFocus.ts`) runs deepghs [anime_face_detection](https://huggingface.co/deepghs/anime_face_detection) face_detect_v1.4_n (MIT), following the author's preprocessing: stretched to at most 640 px, rounded up to multiples of 32, RGB 0–1. Candidates over the author's threshold (0.278) are merged when they overlap (IoU 0.7). Faces at least 60% as sure as the best one count as a group, and the picture's offset is solved so the group's centre lands at 50% / 42% of the box, then the usual limits keep the box filled.
- **Upscaling** (`utils/upscale.ts`) runs [Real-ESRGAN](https://github.com/xinntao/Real-ESRGAN) animevideov3 (Xintao Wang, BSD 3-Clause), a small 4× model, as the ONNX export at [skillsafe-ai/realesr-animevideov3](https://huggingface.co/skillsafe-ai/realesr-animevideov3). It works in 192 px tiles with 12 px of overlap (all the same size, so WebGPU prepares the model once), so phones don't run out of memory and there are no seams; 2× is the 4× result made smaller. Pictures over 1024 px are made smaller first, so the result is at most 4096 px. Colors are spread into fully transparent pixels first so cut-outs don't get a dark fringe, and the original transparency is put back at the new size.
- **Background blur** (`utils/backgroundBlur.ts`) uses a cut-out model to find the character. The character is taken out of the picture before blurring, and the blurred, partly see-through background is read back from the canvas, which divides by how much background each spot had: so the character's colors don't smear into the background as a halo. The blur is a share of the picture's size, so the smaller preview matches the result.
- **Sticker outline** (`utils/pictureEffects.ts`, `StrokeFilter.tsx`): the picture's transparency is blurred and cut off at a low level (6%), which grows its shape outward by the outline width (sigma = width / 1.555) with rounded corners; a steep linear alpha step keeps the edge about 1.2 px soft. On screen it's an SVG filter (feGaussianBlur → feFuncA → flood → merge), in the download the same steps on a canvas (`ctx.filter` blur, then the alpha step per pixel), so they match.
- **Curved text** (`utils/curvedText.ts`) places each letter on the arc from canvas measurements (each letter's advance is what it adds to the line, so kerning is kept). The preview draws those letters as an SVG and the download on the canvas, so they match. A gradient is spread over the whole text and cut to the letters (a gradient on each turned letter would turn with it): an SVG mask on screen, a separate layer in the download. Lines use circles one line height apart, sized so no line bends more than the chosen curve.
- **Automatic cut-out** (`utils/autoCutout.ts`) runs one of two ISNet models: [skytnt/anime-seg](https://huggingface.co/skytnt/anime-seg) (Apache-2.0) for anime, or IS-Net general use ([DIS](https://github.com/xuebinqin/DIS), Xuebin Qin et al., Apache-2.0, as distributed by rembg; copy at [skillsafe-ai/isnet-general-use](https://huggingface.co/skillsafe-ai/isnet-general-use)) for photos. Each follows its own reference preprocessing (anime: fitted on black, 0–1; photo: stretched to 1024², ImageNet means, output stretched to 0–1). Both run with onnxruntime-web, on WebGPU when the browser has it and WebAssembly otherwise. The runtime and the model load only when someone taps *Auto*; the model is kept in Cache Storage and can be deleted from the same dialog.
- **Post cards** (`utils/post.ts`) are laid out and drawn on a canvas by one function, used for the preview as well as the download, so line breaks match exactly. *Import* calls `/api/post` (`api/post.ts`, a Vercel function that `npm run dev` also serves), which reads X's public embed data for the post; the pictures and clip then load straight from X's servers (with no referrer, which X's video server requires). A card's clip is decoded frame by frame in video exports, like a video in a box, and its sound is mixed in.
- **Panel detection** (`utils/panelDetect.ts`) shrinks the page and reads the gutter color from its outer edge (white unless the edge is almost all dark). It then cuts the page along gutters, rows first, then columns, and repeats on each piece. A gutter is a band of gutter-colored lines with a straight panel frame along it. The frame is what tells it apart from a white sky inside a panel or the white space beside a black coat. Only the gutters matter, so panels that run off the page or are open on a side stay whole. If a speech bubble blocks part of a gutter, the strongest thin band that is at least half gutter is cut instead, as long as frames run along both sides. A piece left at the end is a panel if frames (or the page edge) run along at least two of its sides, so titles and sound effects alone on the white space are dropped. Slanted gutters can't be cut along a straight line, so panels split by one stay together in one box. Reading order uses the same idea on the boxes: rows top to bottom, then columns right to left (or left to right). So a tall panel beside two stacked ones is read before them, as on paper.
- **Card styles** (`utils/postPlatforms.ts` for Instagram and TikTok, `utils/chatCard.ts` for chats) return their size and how to paint themselves; `utils/post.ts` picks the style and draws the card around it, and `utils/postKit.ts` holds what they share (line breaking, profile pictures, icons).
- **Video export** (`utils/videoExport.ts`) decodes exactly the frame each video needs for every output frame, draws it with the same `drawTemplate` function, encodes H.264 with WebCodecs and adds the original audio. The result is frame-accurate, unlike a screen recording.
