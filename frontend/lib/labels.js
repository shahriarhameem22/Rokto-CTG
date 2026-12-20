export const GROUPS = ["A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-"];
export const showGroup = (g) => (g || "").replace("-", "−");

// [English, Bangla, colour]
export const REQUEST_STATUS = {
  pending: ["Waiting for review", "যাচাইয়ের অপেক্ষায়", "amber"],
  verifying: ["Being checked", "যাচাই চলছে", "amber"],
  notifying: ["Alerting donors", "রক্তদাতাদের জানানো হচ্ছে", "navy"],
  responses_received: ["Donors responded", "রক্তদাতা সাড়া দিয়েছেন", "green"],
  fulfilled: ["Fulfilled", "সম্পন্ন", "green"],
  cancelled: ["Cancelled", "বাতিল", "grey"],
  expired: ["Expired", "মেয়াদ শেষ", "grey"],
};
export const VERIFY_STATUS = {
  unverified: ["Not verified", "যাচাই হয়নি", "grey"],
  pending: ["Pending review", "যাচাইয়ের অপেক্ষায়", "amber"],
  verified: ["Verified", "যাচাইকৃত", "green"],
  rejected: ["Needs changes", "পরিবর্তন দরকার", "red"],
};
export const CAMPAIGN_STATUS = {
  pending: ["Waiting for approval", "অনুমোদনের অপেক্ষায়", "amber"],
  approved: ["Open", "চালু", "green"],
  rejected: ["Not approved", "অনুমোদিত হয়নি", "red"],
  cancelled: ["Cancelled", "বাতিল", "grey"],
};
export const AVAILABILITY = {
  available: ["Available", "প্রস্তুত আছি"],
  unavailable: ["Temporarily unavailable", "সাময়িকভাবে অনুপলব্ধ"],
  dnd: ["Do not disturb", "বিরক্ত করবেন না"],
};
export const BADGES = {
  first_donation: ["First donation", "প্রথম রক্তদান"],
  regular_donor: ["Regular donor", "নিয়মিত রক্তদাতা"],
  community_hero: ["Community hero", "কমিউনিটি হিরো"],
};
export const DONATION_TYPE = {
  whole_blood: ["Whole blood", "সম্পূর্ণ রক্ত"],
  platelets: ["Platelets", "প্লাটিলেট"],
  plasma: ["Plasma", "প্লাজমা"],
};
export const ROLES = {
  user: ["Member", "সদস্য"], organizer: ["Organizer", "আয়োজক"],
  verifier: ["Verifier", "যাচাইকারী"], admin: ["Admin", "অ্যাডমিন"],
};
