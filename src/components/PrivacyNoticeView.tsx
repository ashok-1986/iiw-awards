import { NOTICE_VERSION } from '../lib/consent.ts';

const SECTIONS: [string, string][] = [
  ['Who we are', 'Inspiring Indian Women (IIW) runs the IIW She Inspires Awards and decides how your information is used. Alchemetryx builds and runs this website on IIW\u2019s instructions.'],
  ['What we collect', 'For the nominee: name, role, organisation, email, phone, links to her social media, website or bio (for example LinkedIn, Instagram, Facebook, X, TikTok or YouTube), photo, the description of her work, and any supporting documents, videos or links. For the person nominating: name, email, phone and relationship. For under-18s: parent or guardian name and email. Some categories also tell us about disability, health or sexual orientation.'],
  ['Why we use it', 'To receive nominations, judge them, contact people about the awards (including by email to confirm a nomination, or to tell a woman she has been nominated) and organise the ceremony. We do not sell it or use it for marketing.'],
  ['Our legal basis', 'Your consent. For information about disability, health or sexual orientation, the nominee\u2019s explicit consent.'],
  ['Who sees it', 'IIW administrators, the authorised jury, and our service providers who host the website and send our emails. If the jury confirms a nominee, we will ask her (or her parent or guardian) before posting her name, photo and story on social media for public voting. Nothing about a nominee is published without that agreement.'],
  ['Drafts on your device', 'If you allow preference storage, the text you type in the nomination form is kept on your own device for up to 7 days so you can finish later. It is removed when you submit or clear the form. Photos and files are not kept, and nothing is kept for under-18s or the categories about disability or sexual orientation.'],
  ['How long we keep it', 'Unsuccessful nominations are deleted within 6 months after the ceremony. Records of finalists and winners may be kept in the awards archive.'],
  ['Your rights', 'You can ask to see, correct or delete your information, or withdraw consent at any time, free of charge. We reply within one month.'],
  ['If you were nominated by someone else', 'You have the same rights. Contact us and we will remove your nomination if you wish.'],
  ['Contact and complaints', 'Email inspiringiw@gmail.com, support@inspiringindianwomen.org or rashmimishra@inspiringindianwomen.org. You can also complain to the Information Commissioner\u2019s Office at ico.org.uk.'],
];

export function PrivacyNoticeView() {
  return (
    <div className="mx-auto max-w-[760px] px-6 py-12 text-sm leading-relaxed text-[#1E1619]">
      <h1 className="font-editorial text-4xl font-semibold">Awards Privacy Notice</h1>
      <p className="mt-2 text-xs text-[#6E6164]">Version {NOTICE_VERSION}</p>
      {SECTIONS.map(([heading, body]) => (
        <section key={heading} className="mt-6">
          <h2 className="font-editorial text-xl font-semibold">{heading}</h2>
          <p className="mt-2">{body}</p>
        </section>
      ))}
    </div>
  );
}
