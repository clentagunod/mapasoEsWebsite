import { PageTemplate } from '../../components/ui/PageTemplate';
import { Placeholder } from '../../components/ui/Placeholder';
import { ZoomableImage } from '../../components/ui/ZoomableImage';
import { config } from '../../config/config';
import { asset } from '../../lib/asset';

export default function AwardsPage() {
  const { awards } = config;
  return (
    <PageTemplate title="Awards" description="Celebrating the achievements of our learners, teachers, and school community.">
      {awards.length ? (
        <div className="editorial-grid">
          {awards.map((award, index) => (
            <article className="editorial-card reveal" key={`${award.title}-${index}`}>
              <ZoomableImage className="editorial-media" src={asset(award.snapshot)} alt={`${award.title} award`} />
              <div className="editorial-content">
                {award.year && <p className="editorial-meta">{award.year}</p>}
                <h2>{award.title}</h2>
                <p>{award.description}</p>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <Placeholder icon="award" title="No awards posted yet">
          Recognitions earned by our learners and staff will be featured here.
        </Placeholder>
      )}
    </PageTemplate>
  );
}
