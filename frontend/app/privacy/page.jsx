import Prose from "@/components/prose";
import { ArtPrivacy } from "@/components/art";
export const metadata = { title: "Privacy" };
export default function Page() {
  return <Prose title={["Privacy notice", "গোপনীয়তা নীতি"]} art={<ArtPrivacy />} sections={[
    ["What we collect", "আমরা যা সংগ্রহ করি", "Your name, email and phone number. Donors also give their blood group, date of birth, neighbourhood, donation history and two verification documents.", "আপনার নাম, ইমেইল ও ফোন নম্বর। রক্তদাতারা আরও দেন রক্তের গ্রুপ, জন্মতারিখ, এলাকা, রক্তদানের ইতিহাস ও দুটি যাচাইয়ের কাগজ।"],
    ["What others can see", "অন্যরা যা দেখতে পান", "If you choose to be listed, people see your first name with an initial, blood group and area. Your phone number is shared only with a requester you agree to help, while that request is open.", "আপনি তালিকায় থাকতে চাইলে মানুষ শুধু সংক্ষিপ্ত নাম, রক্তের গ্রুপ ও এলাকা দেখেন। আপনি যাঁকে সাহায্য করতে রাজি হন, শুধু তিনিই অনুরোধ চালু থাকা পর্যন্ত আপনার ফোন নম্বর দেখেন।"],
    ["Your documents", "আপনার কাগজপত্র", "Verification files are encrypted. Only authorised reviewers can open them, and each view is recorded. They are deleted automatically after the review period, which is 30 days unless an administrator changes it.", "যাচাইয়ের ফাইল এনক্রিপ্ট করা থাকে। শুধু অনুমোদিত যাচাইকারীরা খুলতে পারেন এবং প্রতিবার দেখার রেকর্ড থাকে। যাচাইয়ের পর নির্ধারিত মেয়াদ শেষে এগুলো আপনাআপনি মুছে যায়; প্রশাসক না বদলালে মেয়াদ ৩০ দিন।"],
    ["Companies that help us", "যাদের সেবা ব্যবহার করি", "We use hosting providers to run the site, an email provider to send alerts, your browser's push service, and OpenStreetMap to show maps. If the AI assistant is switched on, your question is sent to an AI provider, so don't type personal details there.", "সাইট চালাতে হোস্টিং সেবা, অ্যালার্ট পাঠাতে ইমেইল সেবা, ব্রাউজারের পুশ সেবা এবং মানচিত্রের জন্য OpenStreetMap ব্যবহার করি। এআই সহকারী চালু থাকলে আপনার প্রশ্ন এআই সেবাদাতার কাছে যায়, তাই সেখানে ব্যক্তিগত তথ্য লিখবেন না।"],
    ["Your choices", "আপনার পছন্দ", "You can pause alerts, withdraw consent, edit your details or delete your account in Settings at any time.", "সেটিংসে গিয়ে যেকোনো সময় অ্যালার্ট থামাতে, সম্মতি তুলে নিতে, তথ্য বদলাতে বা অ্যাকাউন্ট মুছতে পারেন।"],
  ]} />;
}
