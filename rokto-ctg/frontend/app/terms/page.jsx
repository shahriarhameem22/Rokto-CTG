import Prose from "@/components/prose";
export const metadata = { title: "Terms" };
export default function Page() {
  return <Prose title={["Terms of use", "ব্যবহারের শর্তাবলি"]} sections={[
    ["Be honest", "সত্য তথ্য দিন", "Give correct information and make requests only for a real need. We may close false requests and suspend accounts.", "সঠিক তথ্য দিন এবং শুধু প্রকৃত প্রয়োজনে অনুরোধ করুন। মিথ্যা অনুরোধ আমরা বন্ধ এবং অ্যাকাউন্ট স্থগিত করতে পারি।"],
    ["Donation is voluntary", "রক্তদান স্বেচ্ছামূলক", "Nobody has to donate, and you may change your mind at any time. Offering or asking for payment for blood is not allowed.", "কেউ রক্ত দিতে বাধ্য নন এবং যেকোনো সময় মত বদলাতে পারেন। রক্তের জন্য টাকা দেওয়া বা চাওয়া নিষিদ্ধ।"],
    ["Respect privacy", "গোপনীয়তা রক্ষা করুন", "Use a phone number you receive here only for that blood request. Don't save, share or publish it.", "এখানে পাওয়া ফোন নম্বর শুধু ওই অনুরোধের জন্য ব্যবহার করুন। সংরক্ষণ, শেয়ার বা প্রকাশ করবেন না।"],
    ["No guarantee", "কোনো নিশ্চয়তা নেই", "We can't promise that a donor will be found or will be medically suitable. Always contact the hospital as well.", "রক্তদাতা পাওয়া যাবে বা তিনি চিকিৎসাগতভাবে উপযুক্ত হবেন, এমন নিশ্চয়তা আমরা দিতে পারি না। সব সময় হাসপাতালের সাথেও যোগাযোগ করুন।"],
  ]} />;
}
