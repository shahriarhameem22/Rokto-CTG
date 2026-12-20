import Prose from "@/components/prose";
import { ArtVerify } from "@/components/art";
export const metadata = { title: "Safety" };
export default function Page() {
  return <Prose title={["Safety", "নিরাপত্তা"]} art={<ArtVerify />} sections={[
    ["Medical staff decide", "সিদ্ধান্ত চিকিৎসাকর্মীদের", "A reminder or a match only means a donor may be ready for screening. Qualified staff check each donor and make the final decision.", "মনে করিয়ে দেওয়া বা মিল পাওয়ার অর্থ শুধু এই যে রক্তদাতা স্ক্রিনিংয়ের জন্য প্রস্তুত হতে পারেন। যোগ্য কর্মীরা প্রত্যেককে পরীক্ষা করে চূড়ান্ত সিদ্ধান্ত নেন।"],
    ["Blood is always tested", "রক্ত সব সময় পরীক্ষা করা হয়", "A matching blood group is not enough. The hospital must test and cross-match blood before a transfusion.", "রক্তের গ্রুপ মিললেই যথেষ্ট নয়। রক্ত দেওয়ার আগে হাসপাতালকে পরীক্ষা ও ক্রস-ম্যাচ করতে হবে।"],
    ["Meet at the hospital", "হাসপাতালে দেখা করুন", "Donate only at a hospital or an authorised blood bank. Don't go to a private address, and tell someone where you are going.", "শুধু হাসপাতাল বা অনুমোদিত ব্লাড ব্যাংকে রক্ত দিন। কারও ব্যক্তিগত ঠিকানায় যাবেন না এবং কোথায় যাচ্ছেন কাউকে জানিয়ে যান।"],
    ["Never pay for a donor", "রক্তদাতার জন্য টাকা দেবেন না", "Donation here is voluntary and unpaid. If someone asks for money, report the request and we will check it.", "এখানে রক্তদান স্বেচ্ছামূলক ও বিনামূল্যে। কেউ টাকা চাইলে অনুরোধটি রিপোর্ট করুন, আমরা দেখব।"],
    ["In an emergency", "জরুরি অবস্থায়", "Don't wait only for this website. Contact the hospital's blood bank directly, and call 999 for an ambulance.", "শুধু এই ওয়েবসাইটের জন্য অপেক্ষা করবেন না। সরাসরি হাসপাতালের ব্লাড ব্যাংকে যোগাযোগ করুন এবং অ্যাম্বুলেন্সের জন্য ৯৯৯ নম্বরে কল করুন।"],
  ]} />;
}
