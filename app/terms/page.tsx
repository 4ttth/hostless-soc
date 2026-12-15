import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/shared/legal-page";

export const metadata: Metadata = { title: "Terms and Conditions · Hostless" };

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms and Conditions"
      intro={
        <p>
          These terms are an agreement between you and Hostless. By creating an account or using Hostless you accept them and our{" "}
          <Link href="/privacy">Privacy Policy</Link>, which explains how we store your personal information and photos.
        </p>
      }
    >
      <section>
        <h2>1. Who can use Hostless</h2>
        <p>
          You must be at least 18 years old and able to agree to these terms. Use your real first name or a name people will
          recognize, and keep your sign-in details to yourself. You are responsible for what happens on your account.
        </p>
      </section>

      <section>
        <h2>2. The AI host</h2>
        <ul>
          <li>
            Each group is run by an AI host instead of a human admin. It welcomes members, answers questions, suggests and plans
            meetups, sends reminders, and holds or removes messages that look unsafe. Every action it takes is listed with its reason.
          </li>
          <li>
            The AI host can make mistakes: venue details, times or answers may be wrong. Check important details yourself before
            you go.
          </li>
          <li>
            Hostless doesn&apos;t check members&apos; identities or backgrounds. You decide whether to attend a meetup, and you
            attend at your own risk.
          </li>
        </ul>
      </section>

      <section>
        <h2>3. Meeting safely</h2>
        <ul>
          <li>Meet only at public places. Don&apos;t share your home address in groups.</li>
          <li>Never send money to members, and don&apos;t move conversations to other apps to arrange payments.</li>
          <li>Report anyone who makes you feel unsafe. If you are in danger, contact local emergency services (911).</li>
        </ul>
      </section>

      <section>
        <h2>4. Your personal information</h2>
        <p>
          To run Hostless we store your account details, your profile (name, bio, city, interests and free times), what you post in
          groups, and the photos you share. Our <Link href="/privacy">Privacy Policy</Link> describes exactly what we store, who
          processes it and how long we keep it. You can delete your account and this information at any time in{" "}
          <Link href="/settings/account">Account settings</Link>.
        </p>
      </section>

      <section>
        <h2>5. Photos and blurring</h2>
        <ul>
          <li>Only share photos you took or have the right to share, and only of people who agreed to be photographed.</li>
          <li>
            Tag the people in your photos honestly. Members can choose to have their face blurred: their face is then blurred in the
            copy the group sees and in the stored original, and we record which faces are blurred.
          </li>
          <li>Faces of people who aren&apos;t tagged as group members are blurred in the copy the group sees.</li>
          <li>
            Don&apos;t try to get around blurring, for example by re-sharing an unblurred copy of someone who chose to be blurred.
          </li>
        </ul>
      </section>

      <section>
        <h2>6. Your content</h2>
        <p>
          You own what you post. You allow Hostless to store it, show it to the members of your groups, and process it (including
          with the AI services listed in the Privacy Policy) to run the service. This permission ends when you delete the content or
          your account, apart from copies in backups that are overwritten within 30 days.
        </p>
      </section>

      <section>
        <h2>7. What isn&apos;t allowed</h2>
        <ul>
          <li>Scams, requests for money, spam, or impersonating someone.</li>
          <li>Harassment, hate, threats, or sexual content involving anyone who hasn&apos;t agreed to it.</li>
          <li>Sharing other people&apos;s private information, including home addresses.</li>
          <li>Trying to manipulate the AI host, to break or overload the service, or to access other people&apos;s accounts.</li>
        </ul>
        <p>
          The AI host may hold or remove messages that break these rules. Members who keep breaking them can be muted, removed from
          groups, or have their account closed. You can appeal a decision in the app.
        </p>
      </section>

      <section>
        <h2>8. Ending your account</h2>
        <p>
          You can delete your account at any time in <Link href="/settings/account">Account settings</Link>; what that deletes is
          listed in the Privacy Policy. We may suspend or close accounts that break these terms or put other members at risk.
        </p>
      </section>

      <section>
        <h2>9. No warranty and limits of liability</h2>
        <p>
          Hostless is provided as it is, without warranties. As far as the law allows, Hostless is not liable for what happens at
          meetups, for what members do or post, or for mistakes made by the AI host. Nothing in these terms limits rights you have
          under Philippine law that can&apos;t be waived.
        </p>
      </section>

      <section>
        <h2>10. Changes, law and contact</h2>
        <p>
          We may update these terms. If a change is important, we&apos;ll tell you in the app before it takes effect; continuing to
          use Hostless after that means you accept the new terms. These terms are governed by the laws of the Philippines. Hostless
          is built by team ssecka.tech; contact the Hostless team through the app with any questions.
        </p>
      </section>
    </LegalPage>
  );
}
