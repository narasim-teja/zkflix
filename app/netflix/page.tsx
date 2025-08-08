import NetflixWrapper from '@/components/NetflixWrapper';
import SessionDebugger from '@/components/SessionDebugger';

export default function NetflixPage() {
  return (
    <div className="container mx-auto p-4">
      <div className="mb-4">
        <SessionDebugger />
      </div>
      <NetflixWrapper />
    </div>
  );
}