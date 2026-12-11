GRADEIT - AI CONDITION GRADING FOR SECOND-HAND ITEMS

HOW IT WORKS
1. Upload up to 8 photos (optionally add a short description).
2. The AI identifies the product (name, brand, model, category from 55 categories,
   subcategory). You can correct anything and press "Re-analyse with my corrections".
3. PHYSICAL condition (0-10) is graded from the photos, with scores for appearance,
   scratches, wear, discoloration, damage, missing parts, cleanliness and "compared with new",
   plus the defects found and what could not be seen.
4. FUNCTIONAL tests: for items with working parts, the AI writes a checklist for that exact
   product. The AI never tests anything itself. You do each test and mark it
   Passed / Failed / Not tested.
5. The OVERALL grade is calculated on the page:
   - No working parts: overall = physical.
   - No tests done yet: overall = physical, and the label says "Function not verified".
   - Otherwise: average of physical and functional, but at most 2 points above the weaker
     of the two. A failed critical test caps functional at 3 and overall at 4.
   - Critical tests count 3 times as much as normal tests.
6. GRADED PHOTOS: choose a layout (Certificate strip, Corner seal, Full frame, Minimal tag),
   preview, and download each photo in full quality (up to 5000 px). Originals are not changed.
   "Certificate strip" and "Full frame" add the label outside the photo, so nothing is covered.

7. PHOTO QUALITY: photos under 1200 px are flagged before analysis. The AI rates each photo
   (Good / Fair / Poor) and never treats "no scratches visible" in an unclear photo as clean.
   When it's unsure, the grade shows a likely range (e.g. "likely 3.5-7.5") and graded photos
   are held back; you can add close-ups and re-analyse, or create them marked "Provisional".

GRADE COLOURS (the score is rounded down, so 8.9 is "Very Good")
10 black with gold (premium) · 9 emerald · 8 blue · 7 cyan-teal · 6 light green ·
5 yellow · 4 orange · 3 dark orange · 2 red · 1 dark red · 0 grey

FILES
- index.html      The page people see (and the watermark drawing).
- categories.js   The 55 categories, subcategories and standard tests. Edit this to change them.
- api/grade.js    The server part. Holds your secret key and asks Claude to identify and grade.
- package.json    Tells Vercel to install the Anthropic library.


HOW TO PUT THIS ONLINE (about 20 minutes)

1. Get an Anthropic API key
   - Go to console.anthropic.com, create an account, add a few euros of credit.
   - Open "API keys", click "Create key", and copy it somewhere safe.

2. Put these files on GitHub
   - Create a free account at github.com.
   - Click "New repository", name it gradeit, then "uploading an existing file".
   - Drag in index.html, categories.js, package.json and the api folder (with grade.js inside).
     Click Commit.

3. Publish with Vercel
   - Create a free account at vercel.com ("Continue with GitHub").
   - Click "Add New... > Project", pick your gradeit repository.
   - Before deploying, open "Environment Variables", add:
       Name:  ANTHROPIC_API_KEY
       Value: (paste your key)
   - Click Deploy. In about a minute you get a live link.

4. Your own name (optional)
   - Buy a domain (for example on Namecheap) and add it in Vercel under Settings > Domains.

GOOD TO KNOW
- Each analysis costs a little API credit. Anyone with your link can use it, so set a
  monthly spend limit in your account settings at console.anthropic.com.
- An analysis takes about 15-40 seconds.
