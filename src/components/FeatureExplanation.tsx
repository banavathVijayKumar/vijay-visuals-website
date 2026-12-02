import React, { useState } from 'react';

interface FeatureExplanationProps {
  lang: 'en' | 'te';
}

type FeatureKey = 'what' | 'why' | 'does' | 'how' | 'benefit' | 'included' | 'extra' | 'limits' | 'after';

interface FeatureTranslations {
  title: string;
  what: string;
  why: string;
  does: string;
  how: string;
  benefit: string;
  included: string;
  extra: string;
  limits: string;
  after: string;
}

interface Feature {
  id: string;
  en: FeatureTranslations;
  te: FeatureTranslations;
}

const FEATURES: Feature[] = [
  {
    id: 'templates',
    en: {
      title: 'Templates & Themes',
      what: 'Ready-made website designs for different business types — grocery, restaurant, clothing, electronics, and more.',
      why: 'You do not need to design from scratch. Pick a design that fits your business and customise it.',
      does: 'Changes the look and layout of your website. You can preview before selecting.',
      how: 'Browse templates on the homepage or marketplace, click Preview, then select the one you like.',
      benefit: 'Saves time and design cost. Get a professional look quickly.',
      included: 'One template is included with your package.',
      extra: 'No extra charge for the included template. Premium add-on templates may cost extra.',
      limits: 'You can only use one template at a time per website. Switching templates may reset customisations.',
      after: 'Your website uses the selected template. You can edit colours, text and images in the builder.',
    },
    te: {
      title: 'టెంప్లేట్లు & థీమ్స్',
      what: 'వివిధ వ్యాపార రకాల కోసం సిద్ధంగా ఉన్న వెబ్‌సైట్ డిజైన్లు — కిరాణా, రెస్టారెంట్, దుస్తులు, ఎలక్ట్రానిక్స్ మరియు మరిన్ని.',
      why: 'మీరు మొదటి నుండి డిజైన్ సృష్టించాల్సిన అవసరం లేదు. మీ వ్యాపారానికి సరిపోయే డిజైన్‌ను ఎంచుకుని అనుకూలీకరించండి.',
      does: 'మీ వెబ్‌సైట్ యొక్క లుక్ మరియు లOutను మారుతుంది. ఎంచుకునే ముందు ప్రివ్యూ చూడవచ్చు.',
      how: 'హోమ్‌పేజీ లేదా మార్కెట్లో టెంప్లేట్లను బ్రౌజ్ చేయండి, ప్రివ్యూపై క్లిక్ చేయండి, ఆ తర్వాత మీకు ఇష్టమైన దాన్ని ఎంచుకోండి.',
      benefit: 'సమయం మరియు డిజైన్ ఖర్చు ఆదా అవుతుంది. త్వరగా ప్రొఫెషనల్ లుక్ పొందవచ్చు.',
      included: 'మీ ప్యాకేజీతో ఒక టెంప్లేట్ చేర్చబడింది.',
      extra: 'చేర్చబడిన టెంప్లేట్‌కు ఎదురి ఖర్చు లేదు. ప్రీమియం అదనపు టెంప్లేట్లకు అదనంగా ఖర్చు కావచ్చు.',
      limits: 'ఒక వెబ్‌సైట్‌కు సమయానికి ఒక టెంప్లేట్ మాత్రమే ఉపయోగించవచ్చు. టెంప్లేట్ మార్చితే కस्टమైజేషన్లు రీసెట్ అవ్వవచ్చు.',
      after: 'మీ వెబ్‌సైట్ ఎంచుకున్న టెంప్లేట్‌ను ఉపయోగిస్తుంది. బిల్డర్‌లో రంగులు, టెక్స్ట్ మరియు చిత్రాలను ఎడిట్ చేయవచ్చు.',
    },
  },
  {
    id: 'website-editor',
    en: {
      title: 'Website Editor',
      what: 'A visual drag-and-drop editor to change text, images, colours and pages on your website.',
      why: 'You can update your website yourself without hiring a developer.',
      does: 'Lets you edit content, swap images, change colours and rearrange sections visually.',
      how: 'Open the Website Editor from your Customer Dashboard, make changes, preview, then publish.',
      benefit: 'Full control over your website content. No coding needed.',
      included: 'Included in all packages.',
      extra: 'No extra charge.',
      limits: 'Changes are draft until you publish. Your package tier may limit the number of pages.',
      after: 'Your edits are saved as a draft. Publish when you are ready.',
    },
    te: {
      title: 'వెబ్‌సైట్ ఎడిటర్',
      what: 'మీ వెబ్‌సైట్‌లో టెక్స్ట్, చిత్రాలు, రంగులు మరియు పేజీలను మార్చడానికి విజువల్ డ్రాగ్-ఆਂడ్-డ్రాప్ ఎడిటర్.',
      why: 'డెవలపర్‌ను నియోజించక మీరు మీ వెబ్‌సైట్‌ను అప్‌డేట్ చేయవచ్చు.',
      does: 'కంటెంట్ ఎడిట్ చేయవచ్చు, చిత్రాలను మార్చవచ్చు, రంగులను మార్చవచ్చు మరియు విభాగాలను విజువల్‌గా అమర్చవచ్చు.',
      how: 'మీ కస్టమర్ డాష్‌బోర్డ్ నుండి వెబ్‌సైట్ ఎడిటర్‌ను తెరవండి, మార్పులు చేయండి, ప్రివ్యూ చేయండి, ఆ తర్వాత ప్రచురించండి.',
      benefit: 'మీ వెబ్‌సైట్ కంటెంట్ పై పూర్టి నియంత్రణ. కోడింగ్ అవసరం లేదు.',
      included: 'అన్ని ప్యాకేజీలలో చేర్చబడింది.',
      extra: 'ఎదురి ఖర్చు లేదు.',
      limits: 'మీరు ప్రచురించే వరకు మార్పులు డ్రాఫ్ట్‌లేంటి. మీ ప్యాకేజీ టైర్ పేజీల సంఖ్యను పరిమితం చేయవచ్చు.',
      after: 'మీ ఎడిట్లు డ్రాఫ్ట్‌గా సేవ్ అవుతాయి. మీరు సిద్ధమైనప్పుడు ప్రచురించండి.',
    },
  },
  {
    id: 'logo-branding',
    en: {
      title: 'Logo & Branding',
      what: 'Upload your business logo and set brand colours for your website.',
      why: 'Your website should look like your business, not a generic template.',
      does: 'Displays your logo in the header and applies your brand colours across the site.',
      how: 'Go to Branding settings in the Website Editor, upload your logo image, and choose your primary colour.',
      benefit: 'Your website looks professional and matches your business identity.',
      included: 'Business logo and brand colours are included.',
      extra: 'No extra charge for standard branding.',
      limits: 'Custom logo design service is not included. You must provide your own logo file.',
      after: 'Your logo and colours appear on your live website.',
    },
    te: {
      title: 'లోగో & బ్రాండింగ్',
      what: 'మీ వ్యాపార లోగోని అప్‌लोడ్ చేయండి మరియు మీ వెబ్‌సైట్ కోసం బ్రాండ్ రంగులను సెట్ చేయండి.',
      why: 'మీ వెబ్‌సైట్ సాధారణ టెంప్లేట్‌లా కాకుండా మీ వ్యాపారంలా కనిపించాలి.',
      does: 'మీ లోగోను హెడర్‌లో చూపిస్తుంది మరియు మీ బ్రాండ్ రంగులను సైట్ పై దర caracteriza.',
      how: 'వెబ్‌సైట్ ఎడిటర్‌లో బ్రాండింగ్ సెట్టింగ్లకు వెళ్లండి, మీ లోగో చిత్రాన్ని అప్‌लोడ్ చేయండి మరియు మీ ప్రాథమిక రంగు ఎంచుకోండి.',
      benefit: 'మీ వెబ్‌సైట్ ప్రొఫెషనల్‌గా కనిపిస్తుంది మరియు మీ వ్యాపార గుర్తింపుతో సరిపోతుంది.',
      included: 'బిజినెస్ లోగో మరియు బ్రాండ్ రంగులు చేర్చబడి ఉన్నాయి.',
      extra: 'ప్రమాణ బ్రాండింగ్‌కు ఎదురి ఖర్చు లేదు.',
      limits: 'కస్టమ్ లోగో డిజైన్ సేవ చేర్చబడలేదు. మీరు మీ స్వంత లోగో ఫైల్ అందించాలి.',
      after: 'మీ లోగో మరియు రంగులు మీ లైవ్ వెబ్‌సైట్ పై కనిపిస్తాయి.',
    },
  },
  {
    id: 'pages-content',
    en: {
      title: 'Pages & Content',
      what: 'Create and edit website pages such as Home, About, Services and Contact.',
      why: 'Your business needs different pages to explain what you offer.',
      does: 'Lets you add, edit and delete pages and their content.',
      how: 'Use the Pages section in the Website Editor to add new pages and edit existing ones.',
      benefit: 'Organise your business information clearly for visitors.',
      included: 'Number of pages depends on your package tier.',
      extra: 'Extra pages beyond your package limit may cost extra.',
      limits: 'Starter package includes limited pages. Higher tiers include more.',
      after: 'Your pages are live on your website after publishing.',
    },
    te: {
      title: 'పేజీలు & కంటెంట్',
      what: 'హోమ్, అబౌట్, సర్వీసెస్ మరియు కంటాక్ట్ వంటి వెబ్‌సైట్ పేజీలను సృష్టించండి మరియు ఎడిట్ చేయండి.',
      why: 'మీ వ్యాపారానికి మీరు ఏమి అందిస్తారో వివరించడానికి untersche pez పేజీలు అవసరం.',
      does: 'పేజీలు మరియు వాటి కంటెంట్‌ను జోడించడానికి, ఎడిట్ చేయడానికి మరియు తొలగించడానికి అనుమతిస్తుంది.',
      how: 'వెబ్‌సైట్ ఎడిటర్‌లో పేజీస్ విభాగాన్ని ఉపయోగించండి, కొత్త పేజీలు జోడించండి మరియు విదيمة లను ఎడిట్ చేయండి.',
      benefit: 'సందర్శకులకు మీ వ్యాపార సమాచారాన్ని స్పష్టంగాுழ ללించండి.',
      included: 'పేజీల సంఖ్య మీ ప్యాకేజీ టైర్ పై ఆధారపడి ఉంటుంది.',
      extra: 'మీ ప్యాకేజీ పరిమితి కంటే అదనపు పేజీలకు అదనంగా ఖర్చు కావచ్చు.',
      limits: 'స్టార్టర్ ప్యాకేజీ పరిమితమైన పేజీలను చేర్చుతుంది. ఉన్నత టైర్లు మరింత చేర్చుతున్నారు.',
      after: 'ప్రచురించने తర్వాత మీ పేజీలు మీ వెబ్‌సైట్ పై లైవ్ అవుతాయి.',
    },
  },
  {
    id: 'products-services',
    en: {
      title: 'Products & Services',
      what: 'Add products or services to your website with prices, descriptions and images.',
      why: 'Customers need to see what you sell before they buy.',
      does: 'Lets you list items with price, stock, photos and details.',
      how: 'Use the Products section in your dashboard, add each item with price and photo, then publish.',
      benefit: 'Customers can browse and buy directly from your website.',
      included: 'Product catalogue is included in Starter and above.',
      extra: 'No extra charge for standard product listings.',
      limits: 'Starter tier may limit the number of products.',
      after: 'Your products appear in your storefront catalogue.',
    },
    te: {
      title: 'ఉತ్పత్తులు & సేవా',
      what: 'ధరలు, వివరణలు మరియు చిత్రాలతో మీ వెబ్‌సైట్‌లో ఉత్పత్తులు లేదా సేవలను జోడించండి.',
      why: 'కస్టమర్లు కొనే ముందు మీరు ఏమి విక్రయిస్తారో చూడాలి.',
      does: 'వస్తువులをリリース ధర, స్టాక్, ఫోటోలు మరియు వివరాలతో జాబితా చేయడానికి అనుమతిస్తుంది.',
      how: 'మీ డాష్‌బోర్డ్‌లో ఉత్పత్తుల విభాగాన్ని ఉపయోగించండి, ప్రతి వస్తువును ధర మరియు ఫోటోతో జోడించండి, ఆ తర్వాత ప్రచురించండి.',
      benefit: 'కస్టమర్లు మీ వెబ్‌సైట్ నుండి ప్రత్యేకంగా బ్రౌజ్ చేసి కొనవచ్చు.',
      included: 'ఉత్పత్తి కేటలాగ్ స్టార్ట్ మరియు అంతకంటే పెద్ద ప్యాకేజీలలో చేర్చబడింది.',
      extra: 'ప్రమాణ ఉత్పత్తి లిస్టింగ్‌కు ఎదురి ఖర్చు లేదు.',
      limits: 'స్టార్ట్ టైర్ ఉత్పత్తుల సంఖ్యను పరిమితం చేయవచ్చు.',
      after: 'మీ ఉత్పత్తులు మీ స్టోర్‌ఫ్రంట్ కేటలాగ్ లో కనిపిస్తాయి.',
    },
  },
  {
    id: 'shopping-cart',
    en: {
      title: 'Shopping Cart',
      what: 'A cart where customers can add items before checking out.',
      why: 'Customers may want to buy multiple items at once.',
      does: 'Lets customers collect items, see the total and proceed to payment.',
      how: 'Customers click Add to Cart on a product page, review the cart, then checkout.',
      benefit: 'Makes buying easy and increases sales.',
      included: 'Included with E-Commerce package and above.',
      extra: 'No extra charge.',
      limits: 'Not available on Starter preview package.',
      after: 'Cart items are saved until checkout or until the session expires.',
    },
    te: {
      title: 'షాపింగ్ కార్ట్',
      what: 'కస్టమర్లు చెకౌట్‌కు నెచ్చే ముందు వస్తువులను జోడించగల కార్ట్.',
      why: 'కస్టమర్లు ఒకే సమయంలో పలふと వస్తువులను కొనాలనుకోవచ్చు.',
      does: 'కస్టమర్లను వస్తువులిజ్య crop, మొత్తం చూడకు మరియు చెల్లింపుకు ముందుStroke.',
      how: 'కస్టమర్లు ఉత్పత్తి పేజీలో car.t ని క్లిక్ చేస్తున్నారు, car.t సమీక్షిస్తున్నారు, ఆ తర్వాత చెకౌట్ చేస్తున్నారు.',
      benefit: 'కొన్నన్నీ సులభం మరియు అమ్మకాలు పెరుగుతాయి.',
      included: 'ఈ-కామర్స్ ప్యాకేజీ మరియు అంతకంటే పెద్ద ప్యాకేజీలతో చేర్చబడింది.',
      extra: 'ఎదురి ఖర్చు లేదు.',
      limits: 'స్టార్ట్ ప్రివ్యూ ప్యాకేజీలో అందుబాటులో లేదు.',
      after: 'car.t వస్తువులు చెకౌట్ లేదా సెషన్ ముగిసే వరకు సేవ్ అవుతాయి.',
    },
  },
  {
    id: 'checkout-payments',
    en: {
      title: 'Checkout & Payments',
      what: 'Secure payment page where customers pay for their order using Razorpay Test Mode.',
      why: 'Customers need a safe way to pay online.',
      does: 'Shows the final amount, accepts payment, and confirms the order server-side.',
      how: 'Customer clicks Continue to Checkout, pays through Razorpay Test, and receives a server-verified confirmation.',
      benefit: 'Secure, server-verified payments with no real money in Preview.',
      included: 'Included with paid packages.',
      extra: 'Payment gateway fees (MDR) are separate and charged by the provider.',
      limits: 'Preview uses Razorpay Test Mode only. No real transactions.',
      after: 'Order is confirmed after server verifies the payment signature.',
    },
    te: {
      title: 'చెకౌట్ & చెల్లింపులు',
      what: 'కస్టమర్లు Razorpay Test Mode ద్వారా తమ ఆర్డర్‌కు చెల్లించవచ్చు ప్రీమియం చెల్లింపు పేజీ.',
      why: 'కస్టమర్లను ఆన్‌లైన్ కి సురక్షితమైన చెల్లింపు మార్గం కావాలి.',
      does: 'తుది మొత్తం చూపిస్తుంది, చెల్లింపు స్వీకరిస్తుంది, మరియు సర్వర్ వైపు ఆర్డర్‌ను ధృవీకరిస్తుంది.',
      how: 'కస్టమర్ Continue to Checkout క్లిక్ చేస్తున్నారు, Razorpay Test ద్వారా చెల్లిస్తున్నారు, మరియు సర్వర్-ధృవీకరించిన nyugtwertung పొందుతున్నారు.',
      benefit: 'ప్రివ్యూలో నిజమైన డబ్బు లేకుండా సురక్షిత, సర్వర్-ధృవీకరించిన చెల్లింపులు.',
      included: 'చెల్లింపుల ప్యాకేజీలలో చేర్చబడింది.',
      extra: 'చెల్లింపు గేట్‌వే రుసుములు (MDR) విడిగా ఉన్నాయి మరియు ప్రొవైడర్ ద్వారా వసూలు చేయబడతాయి.',
      limits: 'ప్రివ్యూ Razorpay Test Mode మాత్రమే ఉపయోగిస్తుంది. నిజమైన లావాదేవీలు లేవు.',
      after: 'సర్వర్ చెల్లింపు স্বাক্ষరం ధృవీకరించిన తర్వాత ఆర్డర్ ధృవీకరించబడుతుంది.',
    },
  },
  {
    id: 'whatsapp-contact',
    en: {
      title: 'WhatsApp & Contact Forms',
      what: 'WhatsApp enquiry button and contact form for customers to reach you.',
      why: 'Customers want a quick way to ask questions before buying.',
      does: 'Lets customers message you on WhatsApp or submit a contact form.',
      how: 'Enable WhatsApp in your dashboard settings and add your WhatsApp number.',
      benefit: 'Direct communication with customers builds trust.',
      included: 'WhatsApp enquiry integration is included.',
      extra: 'WhatsApp Business API charges are separate, if applicable.',
      limits: 'Requires a valid WhatsApp number.',
      after: 'Customers can message you directly from your website.',
    },
    te: {
      title: 'వాట్సాప్ & కంటాక్ట్ ఫార్మ్',
      what: 'కస్టమర్లు మీరికి సంప్రదించడానికి వాట్సాప్ విచారణ బటన్ మరియు కంటాక్ట్ ఫార్మ్.',
      why: 'కస్టమర్లు కొనే ముందు ప్రశ్నలు అడిగేందుకు త్వరితమైన మార్గం కావాలి.',
      does: 'కస్టమర్లను మీకు వాట్సాప్‌లో మెసేజ్ చేయడానికి లేదా కంటాక్ట్ ఫార్మ్ సమర్పించడానికి అనుమతిస్తుంది.',
      how: 'మీ డాష్‌బోర్డ్ సెట్టింగ్లలో వాట్సాప్ ఎనేబుల్ చేయండి మరియు మీ వాట్సాప్ నంబర్ జోడించండి.',
      benefit: 'కస్టములతో ప్రత్యేక సంభాషణ ವಿಶ್ವాసాన్ని పెంచుతుంది.',
      included: 'వాట్సాప్ విచారణ సంభా చేర్చబడింది.',
      extra: 'వాట్సాప్ బిజినెస్ API రుసుములు విడిగా, వర్తించితే.',
      limits: 'చెల్లుబాటు అయ్యే వాట్సాప్ నంబర్ అవసరం.',
      after: 'కస్టమర్లు మీ వెబ్‌సైట్ నుండి ప్రత్యేకంగా మీకు మెసేజ్ చేయవచ్చు.',
    },
  },
  {
    id: 'orders-customers',
    en: {
      title: 'Orders & Customers',
      what: 'View and manage customer orders and customer details.',
      why: 'You need to know who bought what and when.',
      does: 'Lists orders with status, customer name and contact details.',
      how: 'Open the Orders section in your dashboard to view and update orders.',
      benefit: 'Helps you track sales and serve customers better.',
      included: 'Order management is included in Starter and above.',
      extra: 'No extra charge.',
      limits: 'Starter preview has limited order history.',
      after: 'Orders appear in your dashboard after payment confirmation.',
    },
    te: {
      title: 'ఆర్డర్లు & కస్టమర్లు',
      what: 'కస్టమర్ ఆర్డర్లు మరియు కస్టమర్ వివరాలు చూడండి మరియు నిర్వహించండి.',
      why: 'ఎవరు ఏమి కొన్నారు మరియు ఎప్పుడు తెలుసుకోవాలి.',
      does: 'స్టేటస్, కస్టమర్ పేరు మరియు సంప్రదింపు వివరాలతో ఆర్డర్లు జాబితా చేస్తుంది.',
      how: 'ఆర్డర్లు చూడడానికి మరియు అప్‌డేట్ చేయడానికి మీ డాష్‌బోర్డ్‌లో ఆర్డర్స్ విభాగాన్ని తెరవండి.',
      benefit: 'అమ్మకాలను ట్రాక్ చేయడానికి మరియు కస్టమర్లను మెరుగ్గాเซవ చేయడానికి ఉపయోగపడుతుంది.',
      included: 'ఆర్డర్ నిర్వహణ స్టార్ట్ మరియు అంతకంటే పెద్ద ప్యాకేజీలలో చేర్చబడింది.',
      extra: 'ఎదురి ఖర్చు లేదు.',
      limits: 'స్టార్ట్ ప్రివ్యూకు పరిమితమైన ఆర్డర్ చరిత్ర.',
      after: 'చెల్లింపు ధృవీకరణ తర్వాత ఆర్డర్లు మీ డాష్‌బోర్డ్‌లో కనిపిస్తాయి.',
    },
  },
  {
    id: 'domain-publishing',
    en: {
      title: 'Domain & Publishing',
      what: 'Connect your own domain and publish your website.',
      why: 'Your website needs its own web address (like www.yourbusiness.com).',
      does: 'Lets you connect a custom domain and control when your site goes live.',
      how: 'Add your domain in the Domains section, verify DNS, then click Publish.',
      benefit: 'Your business gets a professional web address.',
      included: 'Domain connection is included. Domain registration is separate.',
      extra: 'Domain registration and renewal fees are paid to your registrar.',
      limits: 'Custom domain requires package tier that supports it.',
      after: 'Your website is live at your custom domain after publishing.',
    },
    te: {
      title: 'డొమైన్ & ప్రచురణ',
      what: 'మీ స్వంత డొమైన్ కనెక్ట్ చేయండి మరియు మీ వెబ్‌సైట్ ప్రచురించండి.',
      why: 'మీ వెబ్‌సైట్ SWAP స్వంత వెబ్ చిరునామా కావాలి (ఉదా. www.meebusiness.com).',
      does: 'కస్టమ్ డొమైన్ కనెక్ట్ చేయడానికి మరియు మీ సైట్ ఎప్పుడు లైవ్ అవ్వాలి నియంత్రించడానికి అనుమతిస్తుంది.',
      how: 'డొమైన్ విభాగంలో మీ డొమైన్ జోడించండి, DNS ధృవీకరించండి, ఆ తర్వాత ప్రచురించండి క్లిక్ చేయండి.',
      benefit: 'మీ వ్యాపారానికి ప్రొఫెషనల్ వెబ్ చిరునామా.',
      included: 'డొమైన్ కనెక్షన్ చేర్చబడింది. రిజిస్ట్రేషన్ విడిగా.',
      extra: 'డొమైన్ రిజిస్ట్రేషన్ మరియు పునరుద్ధరణ రుసుములు మీ రిజిస్ట్రార్‌కు చెల్లించబడతాయి.',
      limits: 'కస్టమ్ డొమైన్ మద్దతిస్తే ప్యాకేజీ టైర్ అవసరం.',
      after: 'ప్రచురించిన తర్వాత మీ వెబ్‌సైట్ మీ కస్టమ్ డొమైన్ లో లイブ.',
    },
  },
  {
    id: 'seo-manager',
    en: {
      title: 'SEO Manager',
      what: 'Tools to set SEO title, meta description, keywords and sitemap for your website.',
      why: 'Helps your website appear in search engine results.',
      does: 'Lets you edit SEO fields and submit your sitemap to search engines.',
      how: 'Open SEO settings in your dashboard, fill in title and description, then save.',
      benefit: 'Better visibility in Google and other search engines.',
      included: 'Basic SEO is included in Business package and above.',
      extra: 'No extra charge for basic SEO.',
      limits: 'We do not guarantee Google rankings or indexing.',
      after: 'Search engines can find and index your website pages.',
    },
    te: {
      title: 'SEO మేనేజర్',
      what: 'మీ వెబ్‌సైట్ కోసం SEO టైటిల్, మెటా వివరణ, కీవర్డ్స్ మరియు సైట్మ్యాప్ సెట్ చేయడానికి టూల్స్.',
      why: 'మీ వెబ్‌సైట్ సెర్చ్ ఇంజన్ ఫలితాల్లో కనిపించడానికి ఉపయోగపడుతుంది.',
      does: 'SEO రంగాలు ఎడిట్ చేయడానికి మరియు మీ సైట్మ్యాప్‌ను సెర్చ్ ఇంజన్‌లకు సమర్పించడానికి అనుమతిస్తుంది.',
      how: 'మీ డాష్‌బోర్డ్‌లో SEO సెట్టింగ్లను తెరవండి, టైటిల్ మరియు వివరణ నింపండి, ఆ తర్వాత సేవ్ చేయండి.',
      benefit: 'Google మరియు ఇతర సెర్చ్ ఇంజన్‌లలో మెరుగైన aparece.',
      included: 'ప్రాథమిక SEO బిజినెస్ ప్యాకేజీ మరియు అంతకంటే పెద్ద ప్యాకేజీలలో చేర్చబడింది.',
      extra: 'ప్రాథమిక SEO కు ఎదురి ఖర్చు లేదు.',
      limits: 'మేము Google ర్యాంకింగ్ లేదా ఇండెక్సింగ్ హామీ ఇవ్వం.',
      after: 'సెర్చ్ ఇంజన్‌లు మీ వెబ్‌సైట్ పేజీలను కనుగొని ఇండెక్స్ చేయవచ్చు.',
    },
  },
  {
    id: 'analytics',
    en: {
      title: 'Analytics',
      what: 'Shows website traffic, page views and visitor behaviour.',
      why: 'You need to know how many people visit your site.',
      does: 'Displays visitor counts, popular pages and traffic sources.',
      how: 'Open the Analytics section in your dashboard.',
      benefit: 'Helps you make data-driven decisions.',
      included: 'Analytics is included in Business package and above.',
      extra: 'No extra charge.',
      limits: 'Analytics data is approximate and not real-time.',
      after: 'You can see how visitors use your website.',
    },
    te: {
      title: 'విశ్లేషణ',
      what: 'వెబ్‌సైట్ ట్రాఫిక్, పేజీ వ్యూస్ మరియు సందర్శక ప్రవర్తన చూపిస్తుంది.',
      why: ' ఎంత మంది మీ సైట్‌ను సందర్శిస్తారో మీరు తెలుసుకోవాలి.',
      does: 'సందర్శకుల లెక్క, ప్రజాదరణ பெற்ற పేజీలు మరియు ట్రాఫిక్ మూలాలు చూపిస్తుంది.',
      how: 'మీ డాష్‌బోర్డ్‌లో విశ్లేషణ విభాగాన్ని తెరవండి.',
      benefit: 'డేటా ఆధారిత నిర్ణయాలు తీసుకోవడానికి ఉపయోగపడుతుంది.',
      included: 'విశ్లేషణ బిజినెస్ ప్యాకేజీ మరియు అంతకంటే పెద్ద ప్యాకేజీలలో చేర్చబడింది.',
      extra: 'ఎదురి ఖర్చు లేదు.',
      limits: 'విశ్లేషణ డేటా సuebעה గా ఉంటుంది మరియు రియల్-టाइమ్ కాదు.',
      after: 'మీరు సందర్శకులు మీ వెబ్‌సైట్ ఎలా ఉపయోగిస్తారో చూడవచ్చు.',
    },
  },
  {
    id: 'language-currency',
    en: {
      title: 'Language & Currency',
      what: 'Switch the website interface language and display currency.',
      why: 'Customers prefer to read and pay in their own language and currency.',
      does: 'Changes the text language and shows prices in the selected currency.',
      how: 'Use the language and currency selectors at the top of the page.',
      benefit: 'Makes your website accessible to more customers.',
      included: '12 interface languages and multi-currency display are included.',
      extra: 'No extra charge.',
      limits: 'INR remains the only settlement currency.',
      after: 'Your website displays in the selected language and currency.',
    },
    te: {
      title: 'భాష & కరెన్సీ',
      what: 'వెబ్‌సైర్ ఇంటర్‌ఫేస్ భాష మరియు మల్టీ-కరెన్సీ డిస్‌ప్లే మార్చండి.',
      why: 'కస్టమర్లు తమ స్వంత భాష మరియు కరెన్సీ లో చదివి చెల్లించాలనుకుంటారు.',
      does: 'టెక్స్ట్ భాష మార్చுகிறது మరియు ఎంచుకున్న కరెన్సీ లో ధరలు చూపిస్తుంది.',
      how: 'పేజీ పైభాగంలో భాష మరియు కరెన్సీ సెలెక్ట్రాలను ఉపయోగించండి.',
      benefit: 'మీ వెబ్‌సైట్ మరిన్ని కస్టమర్లకు సులభంగా అందుబాటులో.',
      included: '12 ఇంటర్‌ఫేస్ భాషలు మరియు మల్టీ-కరెన్సీ డిస్‌ప్లే చేర్చబడి ఉన్నాయి.',
      extra: 'ఎదురి ఖర్చు లేదు.',
      limits: 'INR మాత్రమే సెటిల్‌మెంట్ కరెన్సీగా ఉంటుంది.',
      after: 'మీ వెబ్‌సైట్ ఎంచుకున్న భాష మరియు కరెన్సీ లో కనిపిస్తుంది.',
    },
  },
  {
    id: 'backups-security',
    en: {
      title: 'Backups & Security',
      what: 'Automatic backups and security settings for your website.',
      why: 'Protects your website data from accidental loss.',
      does: 'Creates restore points and applies security protections.',
      how: 'Enable backups in your dashboard settings.',
      benefit: 'Your data is safe and recoverable.',
      included: 'Basic backups are included.',
      extra: 'Advanced backup storage may cost extra.',
      limits: 'Backups are stored for a limited period.',
      after: 'You can restore your website from a backup if needed.',
    },
    te: {
      title: 'బాకప్స్ & భద్రత',
      what: 'మీ వెబ్‌సైట్ కోసం ఆటోమేటిక్ బాకప్స్ మరియు భద్రతా సెట్టింగులు.',
      why: 'మీ వెబ్‌సైట్ డేటాను అదనపు నష్టం నుండి కాపాడుతుంది.',
      does: 'రిపేర్ పాయింట్లు సృష్టించడానికి మరియు భద్రతా రక్షణలు వర్తించడానికి అనుమతిస్తుంది.',
      how: 'మీ డాష్‌బోర్డ్ సెట్టింగ్లలో బాకప్స్ ఎనేబుల్ చేయండి.',
      benefit: 'మీ డేటా సురక్షితం మరియు పునరుద్ధరించదగినది.',
      included: 'ప్రాథమిక బాకప్స్ చేర్చబడి ఉన్నాయి.',
      extra: 'అన్నిటో కాన్ఫిగర్ బాకప్ స్టోరేజ్‌కు అదనంగా ఖర్చు కావచ్చు.',
      limits: 'బాకప్స్ పరిమిత సమయం కోసం నిల్వ చేయబడతాయి.',
      after: 'ఈ విధ slučasులో మీరు బాకప్ నుండి మీ వెబ్‌సైట్‌ను పునరుద్ధరించవచ్చు.',
    },
  },
  {
    id: 'support-tickets',
    en: {
      title: 'Support Tickets',
      what: 'Raise support tickets and track their resolution.',
      why: 'You need help when something goes wrong.',
      does: 'Lets you submit a ticket and see updates from the support team.',
      how: 'Open Support in your dashboard, describe your issue, and submit.',
      benefit: 'Get help from the Vijay Visuals team.',
      included: 'Support is included based on your package.',
      extra: 'Extended support may cost extra.',
      limits: 'Support hours depend on your package tier.',
      after: 'The support team reviews your ticket and replies.',
    },
    te: {
      title: 'సపోర్ట్ టికెట్లు',
      what: 'సపోర్ట్ టికెట్లు上げండి మరియు వాటి పరిష్కారాన్ని ట్రాక్ చేయండి.',
      why: 'ఏదో తప్పు జరిగినప్పుడు మీకు సహాయం కావాలి.',
      does: 'ఒక టికెట్ సమర్పించడానికి మరియు సపోర్ట్ బృందం నుండి అప్‌డేట్ చూడడానికి అనుమతిస్తుంది.',
      how: 'మీ డాష్‌బోర్డ్‌లో సపోర్ట్ తెరవండి, మీ సమస్య వివరించండి, మరియు సమర్పించండి.',
      benefit: 'విజయ్ విజువల్స్ బృంద నుండి సహాయం పొందండి.',
      included: 'సపోర్ట్ మీ ప్యాకేజీ ఆధారంగా చేర్చబడింది.',
      extra: 'విస్తారమైన సపోర్ట్‌కు అదనంగా ఖర్చు కావచ్చు.',
      limits: 'సపోర్ట్ గంటలు మీ ప్యాకేజీ టైర్ పై ఆధారపడి ఉంటాయి.',
      after: 'సపోర్ట్ బృంద మీ టికెట్ సమీక్షించి సమాధానం ఇస్తుంది.',
    },
  },
];

export function FeatureExplanation({ lang }: FeatureExplanationProps) {
  const [openIds, setOpenIds] = useState<Set<string>>(new Set());

  const toggle = (id: string) => {
    setOpenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const isOpen = (id: string) => openIds.has(id);

  const getText = (feat: Feature, key: FeatureKey) =>
    lang === 'te' ? feat.te[key] : feat.en[key];

  return (
    <section className="py-16 sm:py-24 bg-[#060609]">
      <div className="max-w-4xl mx-auto px-6 sm:px-8">
        <div className="text-center mb-12">
          <h2 className="text-2xl sm:text-3xl font-serif font-bold text-white mb-4">
            {lang === 'te' ? 'ఏదైనా సమస్యతో సహాయం' : 'Feature Help & Explanations'}
          </h2>
          <p className="text-sm text-[#8E8EA2]">
            {lang === 'te'
              ? 'ప్రతి ఫీచర్ దేనికి ఉపయోగపడుతుంది, ఎందుకు అవసరం మరియు ఎలా ఉపయోగించాలి తెలుసుకోండి.'
              : 'Learn what each feature is for, why it is needed, and how to use it.'}
          </p>
        </div>

        <div className="space-y-4">
          {FEATURES.map((feat) => {
            const open = isOpen(feat.id);
            return (
              <div
                key={feat.id}
                className="rounded-xl border border-[#242433] bg-[#0A0A0F] overflow-hidden transition-colors"
              >
                <button
                  onClick={() => toggle(feat.id)}
                  className="flex items-center justify-between w-full px-6 py-4 text-left bg-[#0A0A0F] hover:bg-[#0E0E15] transition-colors group"
                  aria-expanded={open}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded bg-[#1A1A26] flex items-center justify-center text-[#D4AF37]">
                      {feat.id === 'seo-manager' ? <span className="text-xs">SEO</span> : <span className="text-xs">⚙</span>}
                    </div>
                    <h3 className="font-semibold text-white group-hover:text-[#ECC86A] transition-colors">
                      {lang === 'te' ? feat.te.title : feat.en.title}
                    </h3>
                  </div>
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold transition-transform duration-300 ${
                      open ? 'rotate-180 bg-[#D4AF37] text-[#08080A]' : 'border border-[#2A2A38] text-[#8E8EA2]'
                    }`}
                  >
                    ▾
                  </span>
                </button>

                {open && (
                  <div className="border-t border-[#242433] bg-[#08080A]/50 p-6 space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="space-y-3">
                        <h4 className="text-xs font-bold text-[#D4AF37] uppercase tracking-wider">
                          {lang === 'te' ? 'ఏం ఇది?' : 'What is it?'}
                        </h4>
                        <p className="text-sm text-[#B8B8C8] leading-relaxed">{getText(feat, 'what')}</p>

                        <h4 className="text-xs font-bold text-[#D4AF37] uppercase tracking-wider mt-4">
                          {lang === 'te' ? 'ఏం కావలసినది?' : 'Why is it needed?'}
                        </h4>
                        <p className="text-sm text-[#B8B8C8] leading-relaxed">{getText(feat, 'why')}</p>

                        <h4 className="text-xs font-bold text-[#D4AF37] uppercase tracking-wider mt-4">
                          {lang === 'te' ? 'ఏం చేస్తుంది?' : 'What does it do?'}
                        </h4>
                        <p className="text-sm text-[#B8B8C8] leading-relaxed">{getText(feat, 'does')}</p>
                      </div>
                      <div className="space-y-3">
                        <h4 className="text-xs font-bold text-[#D4AF37] uppercase tracking-wider">
                          {lang === 'te' ? 'ఇది ఎలా ఉపయోగించాలి?' : 'How to use?'}
                        </h4>
                        <p className="text-sm text-[#B8B8C8] leading-relaxed">{getText(feat, 'how')}</p>

                        <h4 className="text-xs font-bold text-[#D4AF37] uppercase tracking-wider mt-4">
                          {lang === 'te' ? 'లాభం?' : 'What benefit?'}
                        </h4>
                        <p className="text-sm text-[#B8B8C8] leading-relaxed">{getText(feat, 'benefit')}</p>

                        <h4 className="text-xs font-bold text-[#D4AF37] uppercase tracking-wider mt-4">
                          {lang === 'te' ? 'ప్యాకేజీలో strokes?' : 'Included in package?'}
                        </h4>
                        <p className="text-sm text-[#B8B8C8] leading-relaxed">{getText(feat, 'included')}</p>

                        <h4 className="text-xs font-bold text-[#D4AF37] uppercase tracking-wider mt-4">
                          {lang === 'te' ? 'ఎదురి ఖర్చు?' : 'Extra cost?'}
                        </h4>
                        <p className="text-sm text-[#B8B8C8] leading-relaxed">{getText(feat, 'extra')}</p>

                        <h4 className="text-xs font-bold text-[#D4AF37] uppercase tracking-wider mt-4">
                          {lang === 'te' ? 'పరిమితులు?' : 'Limitations?'}
                        </h4>
                        <p className="text-sm text-[#B8B8C8] leading-relaxed">{getText(feat, 'limits')}</p>

                        <h4 className="text-xs font-bold text-[#D4AF37] uppercase tracking-wider mt-4">
                          {lang === 'te' ? 'aktivniation తర్వాత?' : 'After activation?'}
                        </h4>
                        <p className="text-sm text-[#B8B8C8] leading-relaxed">{getText(feat, 'after')}</p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
