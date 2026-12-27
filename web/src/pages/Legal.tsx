import { LEAGUE } from '../../../shared/teams.ts';
import { A, useTitle } from '../lib/hooks.tsx';
import { Mail } from '../ui/Login.tsx';

const UPDATED = '25 December 2026';

export function TermsPage() {
  useTitle('Terms and conditions');
  return (
    <article className="prose-legal max-w-3xl">
      <h1>Terms and conditions</h1>
      <p className="text-soft">Last updated: {UPDATED}</p>
      <p>
        These terms apply when you use Krikbuzz Live. By creating an account you agree to them. If you don't agree,
        please don't create an account. You can still watch the match.
      </p>
      <h2>What this site is</h2>
      <p>
        Krikbuzz Live is a hackathon project that shows simulated cricket. The {LEAGUE.name}, its teams, players, scores
        and results are all made up. Any likeness to a real person or team is by chance. This site is not connected with
        any cricket board, league or score website.
      </p>
      <h2>Your account</h2>
      <ul>
        <li>You must be 18 or older, or have permission from a parent or guardian.</li>
        <li>Give a real email address, and keep your password private.</li>
        <li>Use one account per person.</li>
        <li>
          You can delete your account at any time from the{' '}
          <A className="link" href="/account">
            account page
          </A>
          .
        </li>
      </ul>
      <h2>Predictions are only for fun</h2>
      <p>
        Points have no money value. There are no prizes, no entry fees and no betting. Don't use this site for betting
        of any kind.
      </p>
      <h2>Chat rules</h2>
      <ul>
        <li>No abuse, hate, threats, sexual content, spam or private details of other people.</li>
        <li>
          Every message is checked by a word filter and, when it is on, by AI. A message that breaks the rules is
          blocked.
        </li>
        <li>The checks can make mistakes. If a fair message is blocked, email us.</li>
        <li>You own what you write. You let us store it and show it to other fans on this site.</li>
      </ul>
      <h2>AI features</h2>
      <p>
        Commentary, summaries and answers may be written by AI. Numbers come from saved match data, but the wording can
        still be wrong. Don't rely on it for anything important.
      </p>
      <h2>Fair use of the site</h2>
      <ul>
        <li>Don't try to break in, overload the site, or use another person's account.</li>
        <li>Don't use bots to predict, chat or collect data.</li>
      </ul>
      <p>We may limit or close an account that breaks these terms.</p>
      <h2>No promise about service</h2>
      <p>
        The site is free and is given as it is. It may stop, change or have errors. As far as the law allows, we are not
        responsible for losses that come from using it.
      </p>
      <h2>Changes and law</h2>
      <p>If we change these terms, we will update the date at the top. These terms follow the laws of India.</p>
      <h2>Contact</h2>
      <p>
        Questions or complaints: <Mail />
      </p>
    </article>
  );
}
export function PrivacyPage() {
  useTitle('Privacy policy');
  return (
    <article className="prose-legal max-w-3xl">
      <h1>Privacy policy</h1>
      <p className="text-soft">Last updated: {UPDATED}</p>
      <p>We collect only what the site needs. There are no ads and no trackers, and we never sell your data.</p>
      <h2>What we store</h2>
      <div className="scroll-x panel mt-3" tabIndex={0} role="group" aria-label="Table">
        <table className="grid-table [&_td]:!text-left [&_th]:!text-left [&_td]:align-top">
          <thead>
            <tr>
              <th scope="col">Data</th>
              <th scope="col">Why</th>
              <th scope="col">How long</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Name</td>
              <td>Shown next to your chat messages and points</td>
              <td>Until you delete your account</td>
            </tr>
            <tr>
              <td>Email</td>
              <td>To log you in</td>
              <td>Until you delete your account</td>
            </tr>
            <tr>
              <td>Password</td>
              <td>Stored only as a one-way hash. We can't read it.</td>
              <td>Until you delete your account</td>
            </tr>
            <tr>
              <td>Predictions and leagues</td>
              <td>For points and leaderboards</td>
              <td>Until you delete your account</td>
            </tr>
            <tr>
              <td>Chat messages</td>
              <td>To show the chat</td>
              <td>30 days</td>
            </tr>
            <tr>
              <td>Wicket alert address</td>
              <td>Only if you turn alerts on</td>
              <td>Until you turn them off</td>
            </tr>
            <tr>
              <td>IP address</td>
              <td>To stop spam and attacks</td>
              <td>Up to 15 minutes in our app. Our hosting company may keep its own logs.</td>
            </tr>
          </tbody>
        </table>
      </div>
      <h2>How we protect it</h2>
      <ul>
        <li>The live site uses HTTPS, so data is encrypted while it travels.</li>
        <li>Emails and alert addresses are encrypted in the database with AES-256.</li>
        <li>Passwords are hashed with scrypt and a different salt for each user.</li>
        <li>Admin rights are checked on the server for every request.</li>
      </ul>
      <h2>What we share</h2>
      <p>
        Chat messages and questions to "Ask the match" may be sent to AI services (Google Gemini or Groq) to check them
        or answer them. We don't send your name or email. On free plans these companies may use the text to improve
        their services, so don't write private details.
      </p>
      <p>
        If you ask by voice, your browser turns your speech into text. Some browsers send the sound to their own company
        to do this. We never receive the sound.
      </p>
      <p>
        If you choose "Continue with Google", Google tells us your name and email address so we can make or find your
        account. We don't get your Google password or anything else from your Google account.
      </p>
      <p>Our hosting and database companies store data for us. Your browser's push service delivers wicket alerts.</p>
      <h2>On your device</h2>
      <p>
        We don't use tracking cookies. We save your login, settings and the last scorecard in your browser, so the site
        works offline. Logging out removes the login.
      </p>
      <h2>Your choices</h2>
      <p>
        On the{' '}
        <A className="link" href="/account">
          account page
        </A>{' '}
        you can download all your data or delete it straight away. To correct something, take back your consent, or make
        a complaint, email us. We will reply within 30 days.
      </p>
      <h2>Children</h2>
      <p>
        If you are under 18, use this site only with a parent or guardian's permission. A parent can email us to delete
        a child's account.
      </p>
      <h2>Contact</h2>
      <p>
        For anything about your data: <Mail />
      </p>
    </article>
  );
}
