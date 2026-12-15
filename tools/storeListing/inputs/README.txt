Drop your raw S.RING phone screenshots into this folder using these filenames
(or update the filenames in tools/storeListing/slides.json):

  01-home.png         Home screen (live battery arc & S.RING ring button)
  02-dashboard.png    Vitals Dashboard (Heart Rate, SpO2, Temp, Stress, Activity)
  03-sleep.png        Sleep screen (stages breakdown, Sleep Score & Sleep Debt)
  04-resilience.png   Resilience & Recovery screen (14-day recovery breakdown)
  05-history.png      Any metric history screen (month calendar + daily chart)
  06-controls.png     Settings / Controls screen (sensor intervals & alerts)
  07-export.png       Config / Export screen (endpoint URL, payload format & BLE info)

Tips for cleanest results:
- Capture in portrait mode on your iPhone (or Android phone) in dark mode.
- PNG or JPG both work (if using .jpg, update the extension in slides.json or save as .png).
- Then run:
    node tools/storeListing/build-screenshots.mjs
  Or open tools/storeListing/studio.html in your browser to drag & drop images interactively!
