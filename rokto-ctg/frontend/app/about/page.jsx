import Prose from "@/components/prose";
import { ArtConnect } from "@/components/art";
export const metadata = { title: "About" };
export default function Page() {
  return <Prose title={["About Rokto CTG", "রক্ত CTG সম্পর্কে"]} art={<ArtConnect />} sections={[
    ["Why we exist", "আমরা কেন", "When someone needs blood, families often spend hours calling a long list of strangers. Rokto CTG finds suitable donors near the hospital and asks them for you.", "কারও রক্ত লাগলে পরিবারকে প্রায়ই ঘণ্টার পর ঘণ্টা অচেনা মানুষকে ফোন করতে হয়। রক্ত CTG হাসপাতালের কাছের উপযুক্ত রক্তদাতা খুঁজে আপনার হয়ে তাঁদের জিজ্ঞেস করে।"],
    ["How we build trust", "আমরা যেভাবে আস্থা গড়ি", "People review every donor and every request before any alert is sent. Donors choose whether to be listed, when to receive alerts and whom to help.", "কোনো অ্যালার্ট পাঠানোর আগে মানুষ প্রতিটি রক্তদাতা ও অনুরোধ যাচাই করেন। তালিকায় থাকবেন কি না, কখন অ্যালার্ট পাবেন এবং কাকে সাহায্য করবেন, তা রক্তদাতাই ঠিক করেন।"],
    ["What we are not", "আমরা যা নই", "We are not a hospital, blood bank or emergency service. We don't collect, store, test or sell blood.", "আমরা হাসপাতাল, ব্লাড ব্যাংক বা জরুরি সেবা নই। আমরা রক্ত সংগ্রহ, সংরক্ষণ, পরীক্ষা বা বিক্রি করি না।"],
  ]} />;
}
