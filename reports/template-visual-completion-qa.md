# Template visual completion / premium realistic redesign QA

Date: 2026-11-28

Scope: **local source and local production-mode Preview QA only**. No commit, push, merge, Preview deployment, Production deployment, DB write, migration, order, payment, email, customer contact, template activation, checkout unblocking, or paid image subscription was made.

## Current verdict

| Scope | PASS | FAIL | PENDING |
|---|---:|---:|---:|
| Premium realistic photographic redesign, all 36 templates | 36 | 0 | 0 |
| Asset provenance / JPEG / typographic-logo source checks | 36 | 0 | 0 |
| Local production-mode detail-preview QA at 360/375/390/768/1280 px | 36 | 0 | 0 |
| Represented demo interactions (search, chips, enquiry notice, prev/next) | 36 | 0 | 0 |
| Live Preview deployment of this redesign | 0 | 0 | 36 |
| Production deployment | 0 | 0 | 36 |

**Status: LOCAL QA COMPLETE — 36/36 templates PASS at all five required widths.** Deployment remains intentionally PENDING because no external/deployment action is approved.

The previously rejected cartoon-like SVG panel set has been removed from the template visual surfaces. All 36 template IDs and category mappings are unchanged.

## What was changed

- **144 unique licensed photographs** were downloaded and stored locally: one 1600×900 `hero.jpg` and three 900×700 `gallery-*.jpg` files per template. No photo ID is reused across the 36 templates.
- **36 original typographic sample logos** replace the rejected illustration/motif assets. Each `logo.svg` is a local text-and-mark asset with a visible `SAMPLE` label and `data-asset-kind="typographic-sample-logo"`. No real business logo is used.
- **Unique sample business identities** were added for all 36 templates (`SAMPLE ...` names), with distinct palettes, typography, headline/subheadline copy, product/service sample items, and category-specific photography.
- **Marketplace cards** now use the licensed hero JPG as a full-bleed background with subtle sample browser/navigation chrome, a Search cue, the typographic sample logo, an explicit SAMPLE badge, and the existing demo-only labelling.
- **Detail modal** now presents a clearly labelled sample website preview: hero, logo, business name, headline/subheadline, gallery, and three realistic product/service cards from `visual.sampleItems`. Each product/service card uses its own gallery photograph, name, description, price, and category. There are no fake reviews, ratings, testimonials, or business claims.
- **Demo interactions work locally**: sample-item search, category chips, an “Enquire about this sample” button that explicitly states no message was sent, and previous/next template navigation within the filtered catalogue. Search/category state resets when switching templates.
- **Builder handoff remains local and clearly marked**: template draft seeding, safe demo storefronts, `WebsiteBuilder`, and `DemoBusinessBuilder` consume the same `.jpg` hero/gallery and typographic logo paths. Transfer notes now describe licensed Pexels photography and typographic sample logos.
- Pricing, packages, roles, authentication, inactive SKUs, proposed-price labels, Cashfree checkout block, refund/cancellation policy boundary, and all commercial guardrails were left unchanged.

## Provenance and licensing

| Item | Detail |
|---|---|
| Provider | Pexels |
| License | Pexels License — <https://www.pexels.com/license/> |
| Authoritative manifest | `public/templates/photo-provenance.json` |
| Condensed manifest | `public/templates/manifest.json` |
| Coverage | 36 templates × 4 photos = 144 unique licensed photos |
| Local assets | `public/templates/<templateId>/hero.jpg`, `gallery-1.jpg`, `gallery-2.jpg`, `gallery-3.jpg`, `logo.svg` |
| Credit fields | title, description, photographer, photographer URL, source URL, license URL, original URL, local path, dimensions |
| Cost | No paid image subscription; no new recurring cost |
| Logos | Locally generated typographic sample marks only; no third-party business identity |
| Historical note | One earlier original-generation attempt failed with `Invalid credential`. It was not retried and is superseded by the owner-approved licensed-stock route. |

The fetched images comply with the Pexels License and are used as sample/demo preview photography. Photographers are credited per template in the table below and in full in `photo-provenance.json`.

## Per-template status and visual evidence

All statuses below are from the fresh production-build local QA run. `hero` is the 1600×900 banner; `G1`/`G2`/`G3` are the 900×700 gallery/product-card images. Screenshot paths contain the 1280 px detail-preview capture; matching 360, 375, 390, and 768 px captures are in sibling folders.

| # | Template ID | Category | Sample business name | Photo query | Photo credits (role: photo / photographer) | 360/375/390/768/1280 | 1280 screenshot |
|---:|---|---|---|---|---|---|---|
| 1 | `grocery-store` | Grocery Store | SAMPLE FRESH MART | fresh grocery vegetables market produce | hero:[#9705821](https://www.pexels.com/photo/9705821/) Greta Hoffman<br>G1:[#37321079](https://www.pexels.com/photo/37321079/) Muhamad Guruh Budi Hartono<br>G2:[#4173316](https://www.pexels.com/photo/4173316/) Gustavo Fring<br>G3:[#9705830](https://www.pexels.com/photo/9705830/) Greta Hoffman | PASS/PASS/PASS/PASS/PASS | `reports/visual-evidence/1280/01-grocery-store.jpg` |
| 2 | `supermarket` | Supermarket | SAMPLE SUPERMART | supermarket aisle shelves shopping cart | hero:[#7451964](https://www.pexels.com/photo/7451964/) Nothing Ahead<br>G1:[#32550092](https://www.pexels.com/photo/32550092/) Swarup Sarkar<br>G2:[#4053267](https://www.pexels.com/photo/4053267/) Hobi industri<br>G3:[#40069127](https://www.pexels.com/photo/40069127/) Clément Proust | PASS/PASS/PASS/PASS/PASS | `reports/visual-evidence/1280/02-supermarket.jpg` |
| 3 | `clothing-store` | Clothing Store | SAMPLE ETHNIC WEAR | indian saree boutique woman traditional dress | hero:[#4427641](https://www.pexels.com/photo/4427641/) cottonbro studio<br>G1:[#8886948](https://www.pexels.com/photo/8886948/) Lara Jameson<br>G2:[#27139259](https://www.pexels.com/photo/27139259/) Sourabh Narwade<br>G3:[#37442997](https://www.pexels.com/photo/37442997/) ornob Sadi | PASS/PASS/PASS/PASS/PASS | `reports/visual-evidence/1280/03-clothing-store.jpg` |
| 4 | `fashion-boutique` | Fashion Boutique | SAMPLE ATELIER | designer saree fashion boutique | hero:[#8886934](https://www.pexels.com/photo/8886934/) Lara Jameson<br>G1:[#8886932](https://www.pexels.com/photo/8886932/) Lara Jameson<br>G2:[#28851461](https://www.pexels.com/photo/28851461/) Muneeb Malhotra<br>G3:[#35108811](https://www.pexels.com/photo/35108811/) Milton Das | PASS/PASS/PASS/PASS/PASS | `reports/visual-evidence/1280/04-fashion-boutique.jpg` |
| 5 | `mobile-store` | Mobile Store | SAMPLE MOBILE POINT | smartphone mobile phone accessories shop | hero:[#11297769](https://www.pexels.com/photo/11297769/) Mathias Reding<br>G1:[#28919443](https://www.pexels.com/photo/28919443/) webber Amir<br>G2:[#32912404](https://www.pexels.com/photo/32912404/) Büşra Karabal<br>G3:[#6214362](https://www.pexels.com/photo/6214362/) Nataliya Vaitkevich | PASS/PASS/PASS/PASS/PASS | `reports/visual-evidence/1280/05-mobile-store.jpg` |
| 6 | `electronics-store` | Electronics Store | SAMPLE TECH HOUSE | wireless headphones product photography neutral background | hero:[#747438](https://www.pexels.com/photo/747438/) PublicDomainPNG.com<br>G1:[#14935011](https://www.pexels.com/photo/14935011/) Mario Mota<br>G2:[#8038326](https://www.pexels.com/photo/8038326/) Pavel Danilyuk<br>G3:[#27350775](https://www.pexels.com/photo/27350775/) Andrey Matveev | PASS/PASS/PASS/PASS/PASS | `reports/visual-evidence/1280/06-electronics-store.jpg` |
| 7 | `medical-store` | Medical Store | SAMPLE CARE PHARMACY | pharmacy medicine shelves | hero:[#14797855](https://www.pexels.com/photo/14797855/) World Sikh Organization of Canada<br>G1:[#8657301](https://www.pexels.com/photo/8657301/) cottonbro studio<br>G2:[#8657368](https://www.pexels.com/photo/8657368/) cottonbro studio<br>G3:[#8657370](https://www.pexels.com/photo/8657370/) cottonbro studio | PASS/PASS/PASS/PASS/PASS | `reports/visual-evidence/1280/07-medical-store.jpg` |
| 8 | `pharmacy` | Pharmacy | SAMPLE WELLNESS PHARMACY | modern pharmacy wellness products | hero:[#8657366](https://www.pexels.com/photo/8657366/) cottonbro studio<br>G1:[#8657378](https://www.pexels.com/photo/8657378/) cottonbro studio<br>G2:[#7615411](https://www.pexels.com/photo/7615411/) Nataliya Vaitkevich<br>G3:[#15837847](https://www.pexels.com/photo/15837847/) doTERRA International, LLC | PASS/PASS/PASS/PASS/PASS | `reports/visual-evidence/1280/08-pharmacy.jpg` |
| 9 | `hospital-clinic` | Hospital and Clinic | SAMPLE CITY CLINIC | modern clinic reception interior hospital | hero:[#7108325](https://www.pexels.com/photo/7108325/) Pavel Danilyuk<br>G1:[#4269274](https://www.pexels.com/photo/4269274/) Cedric Fauntleroy<br>G2:[#8459996](https://www.pexels.com/photo/8459996/) Los Muertos Crew<br>G3:[#7108330](https://www.pexels.com/photo/7108330/) Pavel Danilyuk | PASS/PASS/PASS/PASS/PASS | `reports/visual-evidence/1280/09-hospital-clinic.jpg` |
| 10 | `restaurant` | Restaurant | SAMPLE SPICE HOUSE | biryani indian restaurant food | hero:[#28909537](https://www.pexels.com/photo/28909537/) Arto Suraj<br>G1:[#32083370](https://www.pexels.com/photo/32083370/) Valeria Boltneva<br>G2:[#28674660](https://www.pexels.com/photo/28674660/) Kunal Lakhotia<br>G3:[#9743517](https://www.pexels.com/photo/9743517/) Alberta Studios | PASS/PASS/PASS/PASS/PASS | `reports/visual-evidence/1280/10-restaurant.jpg` |
| 11 | `cloud-kitchen` | Cloud Kitchen | SAMPLE KITCHEN CO. | chef cooking commercial kitchen restaurant | hero:[#15671373](https://www.pexels.com/photo/15671373/) Luis Becerra Fotógrafo<br>G1:[#2977515](https://www.pexels.com/photo/2977515/) Rene Terp<br>G2:[#38539265](https://www.pexels.com/photo/38539265/) Prateek Lall<br>G3:[#36242473](https://www.pexels.com/photo/36242473/) DΛVΞ GΛRCIΛ | PASS/PASS/PASS/PASS/PASS | `reports/visual-evidence/1280/11-cloud-kitchen.jpg` |
| 12 | `hotel` | Hotel | SAMPLE STAY HOTEL | luxury hotel room interior | hero:[#6434592](https://www.pexels.com/photo/6434592/) Max Vakhtbovych<br>G1:[#40624479](https://www.pexels.com/photo/40624479/) Faheem Ahamad<br>G2:[#97083](https://www.pexels.com/photo/97083/) AS Photography<br>G3:[#7507131](https://www.pexels.com/photo/7507131/) cottonbro studio | PASS/PASS/PASS/PASS/PASS | `reports/visual-evidence/1280/12-hotel.jpg` |
| 13 | `bakery` | Bakery | SAMPLE BAKE HOUSE | artisan bakery pastries bread | hero:[#17593891](https://www.pexels.com/photo/17593891/) Boys in Bristol Photography<br>G1:[#36445141](https://www.pexels.com/photo/36445141/) Yasin Onuş<br>G2:[#40408086](https://www.pexels.com/photo/40408086/) Faheem Ahamad<br>G3:[#31484077](https://www.pexels.com/photo/31484077/) rao qingwei | PASS/PASS/PASS/PASS/PASS | `reports/visual-evidence/1280/13-bakery.jpg` |
| 14 | `jewellery-store` | Jewellery Store | SAMPLE GOLD ATELIER | gold jewellery diamonds shop | hero:[#38774780](https://www.pexels.com/photo/38774780/) Saif photos<br>G1:[#298852](https://www.pexels.com/photo/298852/) Terje Sollie<br>G2:[#29245547](https://www.pexels.com/photo/29245547/) The Glorious Studio<br>G3:[#30541169](https://www.pexels.com/photo/30541169/) Jana Kukebal | PASS/PASS/PASS/PASS/PASS | `reports/visual-evidence/1280/14-jewellery-store.jpg` |
| 15 | `photography-studio` | Portrait & Event Photography | SAMPLE LIGHT STUDIO | photography studio camera equipment | hero:[#18880006](https://www.pexels.com/photo/18880006/) Amar Preciado<br>G1:[#11234300](https://www.pexels.com/photo/11234300/) Amar Preciado<br>G2:[#3653769](https://www.pexels.com/photo/3653769/) Athena Sandrini<br>G3:[#28277575](https://www.pexels.com/photo/28277575/) Dan | PASS/PASS/PASS/PASS/PASS | `reports/visual-evidence/1280/15-photography-studio.jpg` |
| 16 | `video-editing-studio` | Creator Video Portfolio | SAMPLE FRAME LAB | video editing studio workstation | hero:[#11063289](https://www.pexels.com/photo/11063289/) Amar Preciado<br>G1:[#39694504](https://www.pexels.com/photo/39694504/) Jakub Zerdzicki<br>G2:[#30229850](https://www.pexels.com/photo/30229850/) Jakub Zerdzicki<br>G3:[#11025645](https://www.pexels.com/photo/11025645/) Amar Preciado | PASS/PASS/PASS/PASS/PASS | `reports/visual-evidence/1280/16-video-editing-studio.jpg` |
| 17 | `wedding-photography` | Wedding Photography Business | SAMPLE WEDDING STORIES | wedding photography bride groom | hero:[#19027172](https://www.pexels.com/photo/19027172/) Oğuz Uğur<br>G1:[#41220673](https://www.pexels.com/photo/41220673/) Niru Tigga<br>G2:[#38644048](https://www.pexels.com/photo/38644048/) Talha Kuğu<br>G3:[#39447666](https://www.pexels.com/photo/39447666/) Samet Tecimen | PASS/PASS/PASS/PASS/PASS | `reports/visual-evidence/1280/17-wedding-photography.jpg` |
| 18 | `event-management` | Event Management | SAMPLE EVENT STUDIO | wedding stage decoration event venue | hero:[#6028500](https://www.pexels.com/photo/6028500/) HONG SON<br>G1:[#39204572](https://www.pexels.com/photo/39204572/) Cưới Hỏi Hồng Biên<br>G2:[#38605704](https://www.pexels.com/photo/38605704/) Galang Abdian<br>G3:[#33485972](https://www.pexels.com/photo/33485972/) The Visionary Vows | PASS/PASS/PASS/PASS/PASS | `reports/visual-evidence/1280/18-event-management.jpg` |
| 19 | `real-estate` | Real Estate | SAMPLE HOMES | luxury house exterior property | hero:[#4913326](https://www.pexels.com/photo/4913326/) Maria Orlova<br>G1:[#8143683](https://www.pexels.com/photo/8143683/) Max Vakhtbovych<br>G2:[#8082328](https://www.pexels.com/photo/8082328/) Max Vakhtbovych<br>G3:[#323780](https://www.pexels.com/photo/323780/) Expect Best | PASS/PASS/PASS/PASS/PASS | `reports/visual-evidence/1280/19-real-estate.jpg` |
| 20 | `automobile-showroom` | Automobile Showroom | SAMPLE MOTORS | modern car showroom interior neutral vehicles | hero:[#18108314](https://www.pexels.com/photo/18108314/) Dextar Studio ™<br>G1:[#36729871](https://www.pexels.com/photo/36729871/) Vitaly Gariev<br>G2:[#30905269](https://www.pexels.com/photo/30905269/) Borta<br>G3:[#36546530](https://www.pexels.com/photo/36546530/) Valentina Sergi | PASS/PASS/PASS/PASS/PASS | `reports/visual-evidence/1280/20-automobile-showroom.jpg` |
| 21 | `bike-garage` | Bike Garage | SAMPLE RIDE GARAGE | motorcycle garage workshop | hero:[#28220914](https://www.pexels.com/photo/28220914/) Jeremy Stowell<br>G1:[#8550634](https://www.pexels.com/photo/8550634/) Kindel Media<br>G2:[#8550645](https://www.pexels.com/photo/8550645/) Kindel Media<br>G3:[#3855217](https://www.pexels.com/photo/3855217/) Andrea Piacquadio | PASS/PASS/PASS/PASS/PASS | `reports/visual-evidence/1280/21-bike-garage.jpg` |
| 22 | `beauty-salon` | Beauty Salon | SAMPLE STYLE SALON | beauty salon interior styling | hero:[#7195805](https://www.pexels.com/photo/7195805/) Max Vakhtbovych<br>G1:[#7195809](https://www.pexels.com/photo/7195809/) Max Vakhtbovych<br>G2:[#7195811](https://www.pexels.com/photo/7195811/) Max Vakhtbovych<br>G3:[#13068358](https://www.pexels.com/photo/13068358/) Max Vakhtbovych | PASS/PASS/PASS/PASS/PASS | `reports/visual-evidence/1280/22-beauty-salon.jpg` |
| 23 | `spa-wellness` | Spa | SAMPLE CALM SPA | spa wellness massage interior | hero:[#9146381](https://www.pexels.com/photo/9146381/) Ron Lach<br>G1:[#6186738](https://www.pexels.com/photo/6186738/) Tima Miroshnichenko<br>G2:[#7598366](https://www.pexels.com/photo/7598366/) Max Vakhtbovych<br>G3:[#9146378](https://www.pexels.com/photo/9146378/) Ron Lach | PASS/PASS/PASS/PASS/PASS | `reports/visual-evidence/1280/23-spa-wellness.jpg` |
| 24 | `gym-fitness` | Gym and Fitness | SAMPLE STRENGTH CLUB | modern gym fitness equipment | hero:[#4716814](https://www.pexels.com/photo/4716814/) Denys Gromov<br>G1:[#40371849](https://www.pexels.com/photo/40371849/) 大 董<br>G2:[#40371850](https://www.pexels.com/photo/40371850/) 大 董<br>G3:[#40371847](https://www.pexels.com/photo/40371847/) 大 董 | PASS/PASS/PASS/PASS/PASS | `reports/visual-evidence/1280/24-gym-fitness.jpg` |
| 25 | `education-coaching` | Education and Coaching | SAMPLE LEARNING CENTRE | classroom coaching students study | hero:[#18870256](https://www.pexels.com/photo/18870256/) World Sikh Organization of Canada<br>G1:[#18506737](https://www.pexels.com/photo/18506737/) kimmi jun<br>G2:[#6238038](https://www.pexels.com/photo/6238038/) Monstera Production<br>G3:[#35745677](https://www.pexels.com/photo/35745677/) Ahmet Kurt | PASS/PASS/PASS/PASS/PASS | `reports/visual-evidence/1280/25-education-coaching.jpg` |
| 26 | `travel-agency` | Travel Agency | SAMPLE HOLIDAY DESK | tropical beach resort travel destination | hero:[#11435608](https://www.pexels.com/photo/11435608/) Asad Photo Maldives<br>G1:[#20210498](https://www.pexels.com/photo/20210498/) Israel Torres<br>G2:[#7502450](https://www.pexels.com/photo/7502450/) Jess Loiterton<br>G3:[#39592035](https://www.pexels.com/photo/39592035/) Alion N | PASS/PASS/PASS/PASS/PASS | `reports/visual-evidence/1280/26-travel-agency.jpg` |
| 27 | `furniture-store` | Furniture Store | SAMPLE WOOD WORKS | furniture store sofa showroom | hero:[#6758238](https://www.pexels.com/photo/6758238/) Max Vakhtbovych<br>G1:[#7535062](https://www.pexels.com/photo/7535062/) Max Vakhtbovych<br>G2:[#6830012](https://www.pexels.com/photo/6830012/) Tima Miroshnichenko<br>G3:[#13796745](https://www.pexels.com/photo/13796745/) Markus Winkler | PASS/PASS/PASS/PASS/PASS | `reports/visual-evidence/1280/27-furniture-store.jpg` |
| 28 | `interior-design` | Interior Design | SAMPLE SPACE STUDIO | modern interior design living room | hero:[#6980724](https://www.pexels.com/photo/6980724/) Max Vakhtbovych<br>G1:[#7546648](https://www.pexels.com/photo/7546648/) Max Vakhtbovych<br>G2:[#8089172](https://www.pexels.com/photo/8089172/) Max Vakhtbovych<br>G3:[#6920451](https://www.pexels.com/photo/6920451/) Max Vakhtbovych | PASS/PASS/PASS/PASS/PASS | `reports/visual-evidence/1280/28-interior-design.jpg` |
| 29 | `hardware-store` | Hardware Store | SAMPLE TOOL DEPOT | hardware store tools aisle shelves | hero:[#38575493](https://www.pexels.com/photo/38575493/) Joaquin Reyes Ramos<br>G1:[#735338](https://www.pexels.com/photo/735338/) neil kelly<br>G2:[#12917478](https://www.pexels.com/photo/12917478/) Emrah Yazıcıoğlu<br>G3:[#29151932](https://www.pexels.com/photo/29151932/) Zeynep Sude Emek | PASS/PASS/PASS/PASS/PASS | `reports/visual-evidence/1280/29-hardware-store.jpg` |
| 30 | `pet-store` | Pet Store | SAMPLE PET CARE | pet store dog supplies | hero:[#19145874](https://www.pexels.com/photo/19145874/) Goochie Poochie Grooming<br>G1:[#39283097](https://www.pexels.com/photo/39283097/) NEOSiAM 18+<br>G2:[#39611722](https://www.pexels.com/photo/39611722/) Andreas Klug<br>G3:[#6816849](https://www.pexels.com/photo/6816849/) Gustavo Fring | PASS/PASS/PASS/PASS/PASS | `reports/visual-evidence/1280/30-pet-store.jpg` |
| 31 | `organic-farming` | Organic Farming | SAMPLE ORGANIC FIELDS | organic farm fresh vegetables harvest | hero:[#9117894](https://www.pexels.com/photo/9117894/) Alexandra Kollstrem<br>G1:[#3889959](https://www.pexels.com/photo/3889959/) Taryn Elliott<br>G2:[#31834232](https://www.pexels.com/photo/31834232/) Kazys Photography<br>G3:[#38384708](https://www.pexels.com/photo/38384708/) Surya Travel | PASS/PASS/PASS/PASS/PASS | `reports/visual-evidence/1280/31-organic-farming.jpg` |
| 32 | `dairy-business` | Dairy Business | SAMPLE DAIRY FARM | dairy cows farm barn countryside | hero:[#11357087](https://www.pexels.com/photo/11357087/) Mark Stebnicki<br>G1:[#30010790](https://www.pexels.com/photo/30010790/) Jhostin Peraza<br>G2:[#11679513](https://www.pexels.com/photo/11679513/) Mark Stebnicki<br>G3:[#4909803](https://www.pexels.com/photo/4909803/) cottonbro studio | PASS/PASS/PASS/PASS/PASS | `reports/visual-evidence/1280/32-dairy-business.jpg` |
| 33 | `florist-gift-store` | Florist and Gift Store | SAMPLE BLOOM SHOP | flower shop bouquet florist | hero:[#5409690](https://www.pexels.com/photo/5409690/) Amina Filkins<br>G1:[#6764299](https://www.pexels.com/photo/6764299/) Pavel Danilyuk<br>G2:[#35855712](https://www.pexels.com/photo/35855712/) ilayda 0700<br>G3:[#5409707](https://www.pexels.com/photo/5409707/) Amina Filkins | PASS/PASS/PASS/PASS/PASS | `reports/visual-evidence/1280/33-florist-gift-store.jpg` |
| 34 | `legal-financial` | Legal and Financial Services | SAMPLE ADVISORY | law office corporate advisory | hero:[#8112164](https://www.pexels.com/photo/8112164/) Pavel Danilyuk<br>G1:[#5668888](https://www.pexels.com/photo/5668888/) Sora Shimazaki<br>G2:[#6077665](https://www.pexels.com/photo/6077665/) KATRIN BOLOVTSOVA<br>G3:[#5673490](https://www.pexels.com/photo/5673490/) Sora Shimazaki | PASS/PASS/PASS/PASS/PASS | `reports/visual-evidence/1280/34-legal-financial.jpg` |
| 35 | `digital-marketing` | Digital Marketing Agency | SAMPLE GROWTH LAB | digital marketing office team | hero:[#6476192](https://www.pexels.com/photo/6476192/) Mikael Blomkvist<br>G1:[#6476185](https://www.pexels.com/photo/6476185/) Mikael Blomkvist<br>G2:[#6476255](https://www.pexels.com/photo/6476255/) Mikael Blomkvist<br>G3:[#6476785](https://www.pexels.com/photo/6476785/) Mikael Blomkvist | PASS/PASS/PASS/PASS/PASS | `reports/visual-evidence/1280/35-digital-marketing.jpg` |
| 36 | `custom-business` | Custom Business Template | SAMPLE BUSINESS HUB | modern office desk workspace team | hero:[#8102000](https://www.pexels.com/photo/8102000/) Mikhail Nilov<br>G1:[#6326260](https://www.pexels.com/photo/6326260/) olia danilevich<br>G2:[#5918384](https://www.pexels.com/photo/5918384/) Jack Sparrow<br>G3:[#1181358](https://www.pexels.com/photo/1181358/) Christina Morillo | PASS/PASS/PASS/PASS/PASS | `reports/visual-evidence/1280/36-custom-business.jpg` |

## Local QA method

1. Built the current source with `npm run build`.
2. Served the built bundle locally in production mode with `$env:NODE_ENV='production'; cmd.exe /c npm.cmd run start`.
3. Ran `npm run test:template-visual-qa` (headless Chrome over local CDP; no login, DB write, payment, or external action).
4. For each of the 36 templates at each of 360, 375, 390, 768, and 1280 px, the harness opened the detail modal and verified:
   - dialog opened for the intended template;
   - all visible images loaded, were local, and had alt text;
   - all buttons/inputs had accessible names;
   - no horizontal document or dialog overflow;
   - exactly three sample product/service cards;
   - sample website preview, sample disclosure, Pexels attribution, and provenance note were present;
   - no unexpected console errors or failed requests;
   - a JPEG screenshot was captured.
5. At 1280 px the harness also exercised sample search, category chips, the enquiry notice, and prev/next navigation for all 36 templates.

Machine-readable evidence: `reports/template-visual-qa-results.json`. Screenshot count: **180** (36 templates × 5 widths), under `reports/visual-evidence/<width>/`.

## Tests and gates

| Check | Result |
|---|---|
| `npm run lint` (`tsc --noEmit`) | PASS |
| `npm run build` | PASS — only the pre-existing Vite `__dirname` config warning |
| `npm run test:template-visuals` | PASS — 961 checks, 0 failures |
| `npm run test:image-provenance` | PASS — 961 checks, 0 failures |
| `npm run test:template-pricing` | PASS |
| `npm run test:customer-experience` | PASS |
| `npm run test:support-policy` | PASS — 7 passed, 0 failed |
| `npm run test:template-visual-qa` | PASS — 36/36 at 5 widths; 0 unexpected console errors; 0 unexpected failed requests; 36/36 on all four interaction checks |
| `git diff --check` | PASS — pre-existing CRLF/LF warnings only |

The local production server logged pre-existing `ECONNREFUSED` errors for read-only API calls (`/api/tenants`, `/api/plans`, `/api/announcements`, `/api/platform/global?scope=rates`) because no database is running locally. No write succeeded and these did not produce unexpected browser-console or failed-request errors in the marketplace detail previews.

## Blockers and stop boundary

- **No local QA blockers remain.** All 36 templates PASS visually, responsively, and interactively.
- Deployment remains intentionally PENDING: no Preview deployment, Production deployment, commit, push, merge, template activation, price activation, checkout unblocking, DB change, migration, secret change, payment-setting change, email, or customer contact was performed.
- Live Preview currently remains on the older source alias; this local photographic redesign has **not** been deployed there.
- Draft Refund/Cancellation/Payment Policy remains non-binding, `PAYMENT_READINESS.refundPolicyApproved` remains `false`, GST 18% applicability remains unconfirmed, template SKUs remain inactive, and Cashfree checkout remains blocked.

Explicit approval is required before any deploy, commit, push, activation, payment, or other external action.
